import { MDVStorageUtils } from "../core/storage-utils.js";

/**
 * Manages Mermaid v13 diagram style/settings persistence, UI sync, and re-rendering (SRP).
 */
export class DiagramSettingsController {
	constructor(diagramEngine, themeManager) {
		this.diagramEngine = diagramEngine;
		this.themeManager = themeManager;
		this.settings = this.loadSettings();
		this.style = this.loadStyle();
	}

	init(elements, getContext) {
		this.elements = elements;
		this.getContext = getContext;

		this.diagramEngine.setMermaidSettings(this.settings);
		this.syncUI();
		this.diagramEngine.configureMermaid(this.themeManager.getMermaidTheme(), this.style);

		elements.diagramStyleGroup?.querySelectorAll(".style-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				this.style = btn.dataset.style || "auto";
				MDVStorageUtils.setItem("mdv_mermaid_style", this.style);
				this.syncStyleButtons();
				this.diagramEngine.diagramStyle = this.style;
				this.applyAndRerender();
			});
		});

		const selectMap = [
			[elements.selectMermaidCurve, "curve", (v) => v],
			[elements.selectMermaidDir, "direction", (v) => v],
			[elements.selectMermaidSpacing, "spacing", (v) => v],
			[elements.selectMermaidRoughness, "roughness", Number]
		];
		selectMap.forEach(([el, key, cast]) => {
			el?.addEventListener("change", () => {
				this.settings[key] = cast(el.value);
				this.saveSettings();
				void this.applyAndRerender();
			});
		});

		this.fontComboboxCtrl = DiagramSettingsController.bindFontCombobox(
			elements.mermaidFontCombobox,
			this.settings.fontSize || 14,
			(nextSize) => {
				this.settings.fontSize = nextSize;
				this.saveSettings();
				void this.applyAndRerender();
			}
		);

		const toggleMap = [
			[elements.btnMermaidSeqNums, "showSequenceNumbers"],
			[elements.btnMermaidMirror, "mirrorActors"],
			[elements.btnMermaidSyncFont, "syncDocFont"],
			[elements.btnMermaidHtmlLabels, "htmlLabels"]
		];
		toggleMap.forEach(([el, key]) => {
			el?.addEventListener("click", () => {
				this.settings[key] = !this.settings[key];
				this.saveSettings();
				this.syncUI();
				this.applyAndRerender();
			});
		});

		elements.btnMermaidUniformAll?.addEventListener("click", async () => {
			this.diagramEngine.layoutStore?.clearAllDiagramOverrides();
			const ctx = this.getContext?.() || {};
			ctx.docContainer?.querySelectorAll(".diagram-wrapper").forEach((w) => {
				w._syncLocalSettingsUI?.();
			});
			this.syncUniformAllButton();
			await this.applyAndRerender({ onlyInherited: false });
		});

		document.addEventListener("mdviewer:diagram-overrides-changed", () => this.syncUniformAllButton());
		this.syncUniformAllButton();
	}

	loadStyle() {
		const saved = MDVStorageUtils.getItem("mdv_mermaid_style");
		if (saved) return saved;
		return MDVStorageUtils.getItem("mdv_mermaid_look") === "handDrawn" ? "sketch" : "auto";
	}

	loadSettings() {
		const defaults = {
			curve: "basis",
			direction: "auto",
			spacing: "normal",
			fontSize: 14,
			roughness: 1.5,
			syncDocFont: true,
			showSequenceNumbers: false,
			mirrorActors: true,
			htmlLabels: true
		};
		try {
			const raw = MDVStorageUtils.getItem("mdv_mermaid_settings");
			return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
		} catch {
			return defaults;
		}
	}

	saveSettings() {
		MDVStorageUtils.setItem("mdv_mermaid_settings", JSON.stringify(this.settings));
	}

	syncStyleButtons() {
		document.documentElement.setAttribute("data-mermaid-style", this.style);
		this.elements?.diagramStyleGroup?.querySelectorAll(".style-btn").forEach((btn) => {
			const isActive = btn.dataset.style === this.style;
			btn.classList.toggle("active", isActive);
			btn.setAttribute("aria-pressed", String(isActive));
		});
		const roughEl = this.elements?.selectMermaidRoughness;
		if (roughEl) {
			const isSketch = this.style === "sketch";
			roughEl.disabled = !isSketch;
			roughEl.closest(".diagram-ctrl-row")?.classList.toggle("is-disabled", !isSketch);
			roughEl.title = isSketch ? "Sketch Roughness" : "Enable ✏️ Sketch style to adjust Roughness";
		}
	}

	syncUI() {
		this.syncStyleButtons();
		const s = this.settings;
		if (this.elements.selectMermaidCurve) this.elements.selectMermaidCurve.value = s.curve || "basis";
		if (this.elements.selectMermaidDir) this.elements.selectMermaidDir.value = s.direction || "auto";
		if (this.elements.selectMermaidSpacing) this.elements.selectMermaidSpacing.value = s.spacing || "normal";
		this.fontComboboxCtrl?.sync(s.fontSize || 14);
		if (this.elements.selectMermaidRoughness) this.elements.selectMermaidRoughness.value = String(s.roughness || 1.5);

		const syncBtn = (btn, val) => {
			if (!btn) return;
			btn.classList.toggle("active", Boolean(val));
			btn.setAttribute("aria-pressed", String(Boolean(val)));
		};
		syncBtn(this.elements.btnMermaidSeqNums, s.showSequenceNumbers);
		syncBtn(this.elements.btnMermaidMirror, s.mirrorActors !== false);
		syncBtn(this.elements.btnMermaidSyncFont, s.syncDocFont !== false);
		syncBtn(this.elements.btnMermaidHtmlLabels, s.htmlLabels !== false);
	}

	syncUniformAllButton() {
		const btn = this.elements?.btnMermaidUniformAll;
		if (!btn) return;
		const count = this.diagramEngine.layoutStore?.getOverrideCount() || 0;
		btn.disabled = count === 0;
		btn.textContent = count > 0 ? `↺ Uniform All (${count})` : "↺ Uniform All";
	}

	async applyAndRerender({ onlyInherited = true } = {}) {
		this.diagramEngine.setMermaidSettings(this.settings);
		const appMermaidTheme = this.themeManager.getMermaidTheme();
		const ctx = this.getContext?.() || {};
		if (ctx.hasDocument && ctx.docContainer) {
			const scrollArea = ctx.docContainer.closest("#doc-scroll-area") || document.getElementById("doc-scroll-area");
			const prevScroll = scrollArea ? scrollArea.scrollTop : 0;
			await this.diagramEngine.rerenderForTheme(ctx.docContainer, appMermaidTheme, { onlyInherited });
			ctx.docContainer.querySelectorAll(".diagram-wrapper").forEach((w) => {
				w._syncLocalSettingsUI?.();
			});
			this.syncUniformAllButton();
			if (scrollArea && prevScroll > 0) scrollArea.scrollTop = prevScroll;
			if (ctx.docContainer.classList.contains("a4-view-active")) {
				document.dispatchEvent(new CustomEvent("mdviewer:a4-repaginate"));
			}
		} else {
			this.diagramEngine.configureMermaid(appMermaidTheme, this.style);
		}
	}

	static bindFontCombobox(comboboxEl, initialSize, onCommit) {
		if (!comboboxEl) return { sync: () => {} };
		const input = comboboxEl.querySelector(".diagram-font-input");
		const chevron = comboboxEl.querySelector(".diagram-font-chevron");
		const menu = comboboxEl.querySelector(".diagram-font-menu");
		const options = Array.from(menu?.querySelectorAll("li[data-value]") || []);

		let currentSize = Math.max(8, Math.min(32, Number(initialSize) || 14));

		const sync = (size) => {
			currentSize = Math.max(8, Math.min(32, Number(size) || 14));
			if (input) input.value = `${currentSize}px`;
			options.forEach((li) => {
				const isMatch = Number(li.dataset.value) === currentSize;
				li.classList.toggle("active", isMatch);
				li.setAttribute("aria-selected", String(isMatch));
			});
		};

		const closeMenu = () => {
			if (!menu) return;
			menu.hidden = true;
			chevron?.setAttribute("aria-expanded", "false");
		};

		const openMenu = () => {
			if (!menu) return;
			menu.hidden = false;
			chevron?.setAttribute("aria-expanded", "true");
		};

		const commitValue = (raw) => {
			const parsed = parseInt(String(raw).replace(/[^\d]/g, ""), 10);
			const next = Number.isFinite(parsed) ? Math.max(8, Math.min(32, parsed)) : currentSize;
			const changed = next !== currentSize;
			sync(next);
			if (changed) onCommit?.(next);
		};

		sync(currentSize);
		if (comboboxEl.dataset.comboboxBound === "true") {
			return { sync };
		}
		comboboxEl.dataset.comboboxBound = "true";

		chevron?.addEventListener("click", (e) => {
			e.stopPropagation();
			if (menu?.hidden) openMenu();
			else closeMenu();
		});

		input?.addEventListener("focus", () => {
			input.select();
		});

		input?.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				e.preventDefault();
				commitValue(input.value);
				closeMenu();
				input.blur();
			} else if (e.key === "Escape") {
				sync(currentSize);
				closeMenu();
				input.blur();
			} else if (e.key === "ArrowDown") {
				e.preventDefault();
				openMenu();
			}
		});

		input?.addEventListener("blur", () => {
			commitValue(input.value);
		});

		options.forEach((li) => {
			li.addEventListener("mousedown", (e) => {
				e.preventDefault();
				const val = Number(li.dataset.value);
				commitValue(val);
				closeMenu();
			});
		});

		document.addEventListener("click", (e) => {
			if (!comboboxEl.contains(e.target)) closeMenu();
		});

		return { sync };
	}
}
