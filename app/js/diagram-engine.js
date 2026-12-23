import { DiagramLayoutStore } from "./diagram/diagram-layout-store.js";
import { DiagramViewport } from "./diagram/diagram-viewport.js";
import { DiagramNodeMover } from "./diagram/diagram-node-mover.js";
import { MermaidRenderer } from "./diagram/mermaid-renderer.js";
import { DiagramSketchStyler } from "./diagram/sketch-styler.js";
import { DiagramSettingsController } from "./diagram/diagram-settings-controller.js";

/**
 * Facade coordinating Mermaid rendering, RoughJS sketching, viewport controls,
 * node moving, layout persistence, and SVG/PNG export (SRP + DRY).
 */
export class DiagramEngine {
	constructor(config) {
		this.config = config;
		this.layoutStore = new DiagramLayoutStore();
		this.viewport = new DiagramViewport(config);
		this.nodeMover = new DiagramNodeMover(this.layoutStore);
		this.renderer = new MermaidRenderer(config, (wrapper) => this.bindControls(wrapper), this.layoutStore);
	}

	get diagramStyle() {
		return this.renderer.diagramStyle;
	}

	set diagramStyle(style) {
		this.renderer.diagramStyle = style;
	}

	initLayoutModeSlider(sliderEl, docContainer) {
		this.layoutStore.initLayoutModeSlider(sliderEl, docContainer);
	}

	setMermaidSettings(settings) {
		this.renderer.setMermaidSettings(settings);
	}

	configureMermaid(appMermaidTheme, style = this.diagramStyle) {
		this.renderer.configureMermaid(appMermaidTheme, style);
	}

	async renderInContainer(container, options = { lazy: true }) {
		return this.renderer.renderInContainer(container, options);
	}

	async renderAllPending(container) {
		return this.renderer.renderAllPending(container);
	}

	async rerenderForTheme(container, mermaidTheme, options = {}) {
		return this.renderer.rerenderForTheme(container, mermaidTheme, options);
	}

	bindControls(wrapper) {
		const viewportEl = wrapper.querySelector(".diagram-viewport");
		const mermaidEl = viewportEl?.querySelector(".mermaid");
		const svg = viewportEl?.querySelector("svg");
		if (!svg || !mermaidEl) return;

		const eff = this.renderer.getEffectiveConfig(wrapper);
		wrapper.classList.toggle("has-custom-settings", eff.hasOverride);
		wrapper.dataset.diagramStyle = eff.style || "auto";
		if (eff.style === "sketch") {
			DiagramSketchStyler.apply(svg, eff.settings?.roughness || 1.5);
		} else if (eff.style === "pastel") {
			this.renderer.applyPastelPalette(svg);
		}
		this.bindLocalSettings(wrapper);
		this.nodeMover.init(wrapper, svg);
		this.viewport.bindControls(wrapper, svg, mermaidEl, viewportEl);
		document.dispatchEvent(new CustomEvent("mdviewer:diagram-status-refresh"));
	}

	bindLocalSettings(wrapper) {
		const panel = wrapper.querySelector(".diagram-local-settings");
		if (!panel) return;

		const styleSel = panel.querySelector(".local-mermaid-style");
		const curveSel = panel.querySelector(".local-mermaid-curve");
		const dirSel = panel.querySelector(".local-mermaid-dir");
		const spacingSel = panel.querySelector(".local-mermaid-spacing");
		const fontComboboxEl = panel.querySelector(".local-mermaid-font-combobox");
		const roughSel = panel.querySelector(".local-mermaid-roughness");
		const roughField = panel.querySelector(".local-roughness-field");
		const badgeEl = panel.querySelector(".diagram-local-badge");
		const btnUseGlobal = panel.querySelector(".btn-diagram-use-global");
		const toggleBtns = Array.from(panel.querySelectorAll(".local-toggle-btn"));

		const applyOverrideChange = async (patch) => {
			const scrollArea = wrapper.closest("#doc-scroll-area") || document.getElementById("doc-scroll-area");
			const prevScroll = scrollArea ? scrollArea.scrollTop : 0;
			const idx = wrapper._diagramIndex;
			const current = this.layoutStore.getDiagramOverride(idx) || {};
			this.layoutStore.saveDiagramOverride(idx, { ...current, ...patch });
			syncUI();
			document.dispatchEvent(new CustomEvent("mdviewer:diagram-overrides-changed"));
			await this.renderer.rerenderSingleWrapper(wrapper, this.renderer.mermaidTheme);
			if (scrollArea && prevScroll > 0) scrollArea.scrollTop = prevScroll;
			if (wrapper.closest("#doc-container.a4-view-active")) {
				document.dispatchEvent(new CustomEvent("mdviewer:a4-repaginate"));
			}
		};

		const fontCtrl = DiagramSettingsController.bindFontCombobox(
			fontComboboxEl,
			this.renderer.getEffectiveConfig(wrapper).settings.fontSize || 14,
			(nextSize) => void applyOverrideChange({ fontSize: nextSize })
		);

		const syncUI = () => {
			const eff = this.renderer.getEffectiveConfig(wrapper);
			const s = eff.settings;
			wrapper.classList.toggle("has-custom-settings", eff.hasOverride);
			wrapper.dataset.diagramStyle = eff.style || "auto";
			if (badgeEl) {
				badgeEl.textContent = eff.hasOverride ? "Custom" : "Global";
				badgeEl.classList.toggle("is-custom", eff.hasOverride);
			}
			if (btnUseGlobal) btnUseGlobal.disabled = !eff.hasOverride;
			if (styleSel) styleSel.value = eff.style || "auto";
			if (curveSel) curveSel.value = s.curve || "basis";
			if (dirSel) {
				const supportsDir = /^(?:\s*%%[^\n]*\n|\s*)*(?:flowchart|graph|erDiagram|classDiagram|stateDiagram(?:-v2)?)\b/i.test(wrapper._diagramCode || "");
				dirSel.value = s.direction || "auto";
				dirSel.disabled = !supportsDir;
				dirSel.closest(".diagram-ctrl-row")?.classList.toggle("is-disabled", !supportsDir);
				dirSel.title = supportsDir
					? "Diagram Direction"
					: "Direction is not supported for this diagram type";
			}
			if (spacingSel) spacingSel.value = s.spacing || "normal";
			fontCtrl?.sync(s.fontSize || 14);
			if (roughSel) {
				const isSketch = eff.style === "sketch";
				roughSel.value = String(s.roughness || 1.5);
				roughSel.disabled = !isSketch;
				roughField?.classList.toggle("is-disabled", !isSketch);
			}
			toggleBtns.forEach((btn) => {
				const key = btn.dataset.setting;
				const val = key === "showSequenceNumbers" ? Boolean(s[key]) : s[key] !== false;
				btn.classList.toggle("active", val);
				btn.setAttribute("aria-pressed", String(val));
			});
		};

		wrapper._syncLocalSettingsUI = syncUI;
		syncUI();
		if (wrapper.dataset.localSettingsBound === "true") return;
		wrapper.dataset.localSettingsBound = "true";

		const selectBindings = [
			[styleSel, "style", (v) => v],
			[curveSel, "curve", (v) => v],
			[dirSel, "direction", (v) => v],
			[spacingSel, "spacing", (v) => v],
			[roughSel, "roughness", Number]
		];
		selectBindings.forEach(([el, key, cast]) => {
			el?.addEventListener("change", () => void applyOverrideChange({ [key]: cast(el.value) }));
		});

		toggleBtns.forEach((btn) => {
			btn.addEventListener("click", () => {
				const key = btn.dataset.setting;
				if (!key) return;
				const eff = this.renderer.getEffectiveConfig(wrapper);
				const cur = key === "showSequenceNumbers" ? Boolean(eff.settings[key]) : eff.settings[key] !== false;
				void applyOverrideChange({ [key]: !cur });
			});
		});

		btnUseGlobal?.addEventListener("click", async () => {
			const scrollArea = wrapper.closest("#doc-scroll-area") || document.getElementById("doc-scroll-area");
			const prevScroll = scrollArea ? scrollArea.scrollTop : 0;
			this.layoutStore.clearDiagramOverride(wrapper._diagramIndex);
			syncUI();
			document.dispatchEvent(new CustomEvent("mdviewer:diagram-overrides-changed"));
			await this.renderer.rerenderSingleWrapper(wrapper, this.renderer.mermaidTheme);
			if (scrollArea && prevScroll > 0) scrollArea.scrollTop = prevScroll;
			if (wrapper.closest("#doc-container.a4-view-active")) {
				document.dispatchEvent(new CustomEvent("mdviewer:a4-repaginate"));
			}
		});
	}

	fitAll(container) {
		this.viewport.fitAll(container);
	}

	exportDocumentLayouts(docTitle) {
		this.layoutStore.exportDocumentLayouts(docTitle);
	}

	async importDocumentLayouts(file, docContainer) {
		return this.layoutStore.importDocumentLayouts(file, docContainer);
	}
}
