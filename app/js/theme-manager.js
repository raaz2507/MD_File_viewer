import { MDVStorageUtils } from "./core/storage-utils.js";
import { MDVDomUtils } from "./core/dom-utils.js";

/**
 * Manages theme, font family, and font size state (SRP).
 */
export class ThemePreferenceManager {
	constructor(config, onThemeChange) {
		this.config = config;
		this.onThemeChange = onThemeChange;
		this.fontSizePct = config.fontSize.defaultPct;
		this.root = document.documentElement;
		this.themeKeys = Object.keys(config.themes);
	}

	init(elements) {
		this.elements = elements;
		const savedTheme = MDVStorageUtils.getItem(this.config.storage?.theme) ?? this.config.defaultTheme;
		const savedFamily = MDVStorageUtils.getItem(this.config.storage?.fontFamily) ?? this.config.defaultFontFamily;
		const savedAlign = MDVStorageUtils.getItem(this.config.storage?.textAlign) ?? this.config.defaultTextAlign ?? "left";
		const savedColorMode = MDVStorageUtils.getItem(this.config.storage?.colorMode) ?? this.config.defaultColorMode ?? "color";
		const savedCodeTheme = MDVStorageUtils.getItem(this.config.storage?.codeTheme) ?? this.config.defaultCodeTheme ?? "vscode-light";
		const savedCodeBg = MDVStorageUtils.getItem(this.config.storage?.codeBg) ?? this.config.defaultCodeBg ?? "transparent";
		const rawSizePct = MDVStorageUtils.getItem(this.config.storage?.fontSizePct);
		const parsedPct = rawSizePct !== null ? Number(rawSizePct) : NaN;
		const initialSizePct = Number.isFinite(parsedPct) ? parsedPct : this.config.fontSize.defaultPct;

		this.buildThemeSlider(elements.themeSlider, savedTheme);
		MDVDomUtils.populateSelect(elements.selectFontFamily, this.config.fontFamilies, (v) => v, savedFamily);
		if (elements.selectCodeTheme && this.config.codeThemes) {
			MDVDomUtils.populateSelect(elements.selectCodeTheme, this.config.codeThemes, (v) => v, savedCodeTheme);
		}
		if (elements.selectCodeBg && this.config.codeBackgrounds) {
			MDVDomUtils.populateSelect(elements.selectCodeBg, this.config.codeBackgrounds, (v) => v, savedCodeBg);
		}
		this.initFontSizePopover(elements);

		this.applyTheme(savedTheme, false);
		this.applyFontFamily(savedFamily);
		this.applyFontSizePct(initialSizePct);
		this.applyTextAlign(savedAlign);
		this.applyColorMode(savedColorMode);
		this.applyCodeTheme(savedCodeTheme);
		this.applyCodeBg(savedCodeBg);
		const savedLineNums = MDVStorageUtils.getItem("mdviewer_code_line_numbers") !== "false";
		this.applyCodeLineNumbers(savedLineNums);
		const savedTabSize = MDVStorageUtils.getItem("mdviewer_code_tab_size") || "4";
		this.applyTabSize(savedTabSize);
		const savedSoftBreaks = MDVStorageUtils.getItem("mdviewer_soft_breaks") === "true";
		this.applySoftBreaks(savedSoftBreaks, false);

		elements.selectFontFamily?.addEventListener("change", (e) => this.applyFontFamily(e.target.value));
		elements.selectCodeTheme?.addEventListener("change", (e) => {
			if (e.target.value === "__mixed__") return;
			void this.handleGlobalCodeChange("theme", e.target.value);
		});
		elements.selectCodeBg?.addEventListener("change", (e) => {
			if (e.target.value === "__mixed__") return;
			void this.handleGlobalCodeChange("bg", e.target.value);
		});
		document.addEventListener("mdviewer:code-override-change", () => this.syncCodeMixedState());
		elements.textAlignGroup?.querySelectorAll(".align-btn").forEach((btn) => {
			btn.addEventListener("click", () => this.applyTextAlign(btn.dataset.align));
		});
		elements.colorModeSlider?.querySelectorAll(".view-mode-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				this.applyColorMode(btn.dataset.colorMode || "color");
			});
		});
		elements.btnCodeLineNumbers?.addEventListener("click", () => {
			const current = this.root.dataset.codeLineNumbers !== "false";
			this.applyCodeLineNumbers(!current);
		});
		elements.tabSizeSlider?.querySelectorAll(".view-mode-btn").forEach((btn) => {
			btn.addEventListener("click", () => this.applyTabSize(btn.dataset.tabSize || "4"));
		});
		elements.btnSoftBreaks?.addEventListener("click", () => {
			const current = this.root.dataset.softBreaks === "true";
			this.applySoftBreaks(!current, true);
		});
	}

	applyTabSize(sizeKey) {
		const size = String(sizeKey) === "2" ? "2" : "4";
		this.root.style.setProperty("--code-tab-size", size);
		MDVStorageUtils.setItem("mdviewer_code_tab_size", size);
		const slider = this.elements?.tabSizeSlider;
		if (slider) {
			slider.dataset.tabSize = size;
			slider.querySelectorAll(".view-mode-btn").forEach((btn) => {
				btn.setAttribute("aria-checked", String(btn.dataset.tabSize === size));
			});
		}
		document.dispatchEvent(new CustomEvent("mdviewer:tab-size-change", { detail: { tabSize: Number(size) } }));
	}

	applySoftBreaks(enabled, notify = false) {
		const val = Boolean(enabled);
		this.root.dataset.softBreaks = val ? "true" : "false";
		MDVStorageUtils.setItem("mdviewer_soft_breaks", val ? "true" : "false");
		const btn = this.elements?.btnSoftBreaks;
		if (btn) {
			btn.classList.toggle("active", val);
			btn.setAttribute("aria-pressed", String(val));
		}
		if (notify) {
			document.dispatchEvent(new CustomEvent("mdviewer:marked-option-change"));
		}
	}

	applyCodeLineNumbers(show) {
		const enabled = Boolean(show);
		this.root.dataset.codeLineNumbers = enabled ? "true" : "false";
		MDVStorageUtils.setItem("mdviewer_code_line_numbers", enabled ? "true" : "false");
		const btn = this.elements?.btnCodeLineNumbers;
		if (btn) {
			btn.classList.toggle("active", enabled);
			btn.setAttribute("aria-pressed", String(enabled));
		}
	}

	buildThemeSlider(container, selectedKey) {
		if (!container) return;
		container.innerHTML = "";
		container.style.setProperty("--theme-count", String(this.themeKeys.length));

		const thumb = document.createElement("span");
		thumb.className = "theme-slider-thumb";
		this.themeThumb = thumb;
		container.appendChild(thumb);

		this.themeKeys.forEach((key) => {
			const theme = this.config.themes[key];
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "theme-slider-btn";
			btn.dataset.theme = key;
			btn.title = theme.label;
			btn.textContent = theme.short ?? theme.label;
			btn.setAttribute("role", "radio");
			btn.setAttribute("aria-checked", String(key === selectedKey));
			btn.addEventListener("click", () => this.applyTheme(key, true));
			container.appendChild(btn);
		});
	}

	initFontSizePopover(elements) {
		const { btnFontSizeToggle, fontSizeDropdown, fontSizeSlider, btnFontReset, fontSizePopoverWrap } = elements;
		const { minPct, maxPct, step, defaultPct } = this.config.fontSize;

		if (fontSizeSlider) {
			fontSizeSlider.min = String(minPct);
			fontSizeSlider.max = String(maxPct);
			fontSizeSlider.step = String(step);
			fontSizeSlider.addEventListener("input", (e) => this.applyFontSizePct(Number(e.target.value)));
		}

		const setOpen = (open) => {
			fontSizeDropdown?.classList.toggle("open", open);
			fontSizeDropdown?.setAttribute("aria-hidden", String(!open));
		};

		btnFontSizeToggle?.addEventListener("click", (e) => {
			e.stopPropagation();
			setOpen(!fontSizeDropdown?.classList.contains("open"));
		});

		btnFontReset?.addEventListener("click", () => this.applyFontSizePct(defaultPct));

		document.addEventListener("click", (e) => {
			if (fontSizePopoverWrap && !fontSizePopoverWrap.contains(e.target)) {
				setOpen(false);
			}
		});
		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape") setOpen(false);
		});
	}

	applyTheme(themeKey, notify = true) {
		const theme = this.config.themes[themeKey] ? themeKey : this.config.defaultTheme;
		this.root.dataset.theme = theme;
		const idx = Math.max(0, this.themeKeys.indexOf(theme));
		if (this.themeThumb) {
			this.themeThumb.style.transform = `translateX(${idx * 100}%)`;
		}
		this.elements?.themeSlider?.querySelectorAll(".theme-slider-btn").forEach((btn) => {
			btn.setAttribute("aria-checked", String(btn.dataset.theme === theme));
		});
		MDVStorageUtils.setItem(this.config.storage?.theme, theme);
		if (notify && typeof this.onThemeChange === "function") {
			this.onThemeChange(this.getMermaidTheme(theme));
		}
	}

	getMermaidTheme(themeKey = this.root.dataset.theme) {
		return this.config.themes[themeKey]?.mermaidTheme ?? "dark";
	}

	applyFontFamily(familyKey) {
		const family = this.config.fontFamilies[familyKey] ? familyKey : this.config.defaultFontFamily;
		this.root.dataset.fontFamily = family;
		if (this.elements?.selectFontFamily) this.elements.selectFontFamily.value = family;
		MDVStorageUtils.setItem(this.config.storage?.fontFamily, family);
		document.dispatchEvent(new CustomEvent("mdviewer:typography-changed"));
	}

	applyFontSizePct(pct) {
		const { minPct, maxPct, basePx } = this.config.fontSize;
		this.fontSizePct = Math.max(minPct, Math.min(maxPct, Math.round(pct)));
		const px = ((basePx * this.fontSizePct) / 100).toFixed(2);
		this.root.style.setProperty("--doc-font-size", `${px}px`);
		if (this.elements?.fontSizeLabel) this.elements.fontSizeLabel.textContent = `${this.fontSizePct}%`;
		if (this.elements?.fontSizeSlider) this.elements.fontSizeSlider.value = String(this.fontSizePct);
		MDVStorageUtils.setItem(this.config.storage?.fontSizePct, this.fontSizePct);
		document.dispatchEvent(new CustomEvent("mdviewer:typography-changed"));
	}

	applyTextAlign(alignKey) {
		const alignments = this.config.textAlignments || { left: "Left", justify: "Justify", center: "Center", right: "Right" };
		const align = alignments[alignKey] ? alignKey : (this.config.defaultTextAlign ?? "left");
		this.root.dataset.textAlign = align;
		this.elements?.textAlignGroup?.querySelectorAll(".align-btn").forEach((btn) => {
			const isActive = btn.dataset.align === align;
			btn.classList.toggle("active", isActive);
			btn.setAttribute("aria-pressed", String(isActive));
		});
		MDVStorageUtils.setItem(this.config.storage?.textAlign, align);
	}

	applyColorMode(modeKey) {
		const mode = modeKey === "bw" ? "bw" : "color";
		this.root.dataset.colorMode = mode;
		const slider = this.elements?.colorModeSlider;
		if (slider) {
			slider.dataset.colorMode = mode;
			slider.querySelectorAll(".view-mode-btn").forEach((btn) => {
				btn.setAttribute("aria-checked", String(btn.dataset.colorMode === mode));
			});
		}
		MDVStorageUtils.setItem(this.config.storage?.colorMode, mode);
	}

	applyCodeTheme(themeKey) {
		const themes = this.config.codeThemes || { "vscode-light": "VS Code Light" };
		const codeTheme = themes[themeKey] ? themeKey : (this.config.defaultCodeTheme ?? "vscode-light");
		this.root.dataset.codeTheme = codeTheme;
		if (this.elements?.selectCodeTheme) this.elements.selectCodeTheme.value = codeTheme;
		MDVStorageUtils.setItem(this.config.storage?.codeTheme, codeTheme);
	}

	applyCodeBg(bgKey) {
		const bgs = this.config.codeBackgrounds || { transparent: "BG: Transparent" };
		const codeBg = bgs[bgKey] ? bgKey : (this.config.defaultCodeBg ?? "transparent");
		this.root.dataset.codeBg = codeBg;
		if (this.elements?.selectCodeBg) {
			this.setMixedOption(this.elements.selectCodeBg, false);
			this.elements.selectCodeBg.value = codeBg;
		}
		MDVStorageUtils.setItem(this.config.storage?.codeBg, codeBg);
	}

	setMixedOption(selectEl, showMixed) {
		if (!selectEl) return;
		const existing = selectEl.querySelector('option[value="__mixed__"]');
		if (showMixed && !existing) {
			const opt = document.createElement("option");
			opt.value = "__mixed__";
			opt.textContent = "— Mixed —";
			selectEl.insertBefore(opt, selectEl.firstChild);
		} else if (!showMixed && existing) {
			existing.remove();
		}
		if (showMixed) selectEl.value = "__mixed__";
	}

	syncCodeMixedState() {
		const blocks = document.querySelectorAll(".doc-container .code-block-wrap");
		let hasMixedTheme = false;
		let hasMixedBg = false;
		const globalTheme = this.root.dataset.codeTheme || this.config.defaultCodeTheme || "vscode-light";
		const globalBg = this.root.dataset.codeBg || this.config.defaultCodeBg || "transparent";

		blocks.forEach((wrap) => {
			if (wrap.dataset.codeTheme && wrap.dataset.codeTheme !== globalTheme) hasMixedTheme = true;
			if (wrap.dataset.codeBg && wrap.dataset.codeBg !== globalBg) hasMixedBg = true;
		});

		if (this.elements?.selectCodeTheme) {
			this.setMixedOption(this.elements.selectCodeTheme, hasMixedTheme);
			if (!hasMixedTheme) this.elements.selectCodeTheme.value = globalTheme;
		}
		if (this.elements?.selectCodeBg) {
			this.setMixedOption(this.elements.selectCodeBg, hasMixedBg);
			if (!hasMixedBg) this.elements.selectCodeBg.value = globalBg;
		}
	}

	async handleGlobalCodeChange(kind, nextVal) {
		const attr = kind === "theme" ? "codeTheme" : "codeBg";
		const labelMap = kind === "theme" ? (this.config.codeThemes || {}) : (this.config.codeBackgrounds || {});
		const selectEl = kind === "theme" ? this.elements?.selectCodeTheme : this.elements?.selectCodeBg;
		const blocks = Array.from(document.querySelectorAll(".doc-container .code-block-wrap"));
		const customized = blocks.filter((wrap) => Boolean(wrap.dataset[attr]));

		if (customized.length > 0) {
			const details = customized.map((wrap) => {
				const idx = wrap.dataset.codeIndex || "?";
				const lang = wrap.dataset.codeLang || "CODE";
				const pageEl = wrap.closest(".a4-page");
				const pageLabel = pageEl?.getAttribute("data-page-number") || "Continuous View";
				const valLabel = labelMap[wrap.dataset[attr]] || wrap.dataset[attr];
				return `${pageLabel} — Code Block #${idx} (${lang}) [${valLabel}]`;
			});
			const confirmed = await MDVDomUtils.showConfirmDialog(
				kind === "theme" ? "Apply Code Syntax Theme Uniformly?" : "Apply Code Background Uniformly?",
				`Applying "${labelMap[nextVal] || nextVal}" globally will remove custom settings on ${customized.length} code block(s):`,
				details
			);
			if (!confirmed) {
				this.syncCodeMixedState();
				return;
			}
			customized.forEach((wrap) => {
				delete wrap.dataset[attr];
			});
			this.clearSavedBlockOverrides(kind);
		}

		if (kind === "theme") {
			this.applyCodeTheme(nextVal);
			if (selectEl) this.setMixedOption(selectEl, false);
		} else {
			this.applyCodeBg(nextVal);
		}
	}

	clearSavedBlockOverrides(kind) {
		const key = this.config.storage?.codeBlockOverrides || "mdviewer_code_block_overrides";
		const all = MDVStorageUtils.getJson(key, {});
		const docKey = MDVStorageUtils.getDocKey();
		const docMap = all[docKey];
		if (!docMap) return;
		Object.keys(docMap).forEach((idx) => {
			delete docMap[idx][kind];
			if (Object.keys(docMap[idx]).length === 0) delete docMap[idx];
		});
		if (Object.keys(docMap).length === 0) delete all[docKey];
		MDVStorageUtils.setJson(key, all);
	}
}
