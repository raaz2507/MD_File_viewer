/**
 * Facade coordinating Mermaid rendering, RoughJS sketching, viewport controls,
 * node moving, layout persistence, and SVG/PNG export (SRP + DRY).
 */
class DiagramEngine {
	constructor(config) {
		this.config = config;
		this.layoutStore = new window.DiagramLayoutStore();
		this.viewport = new window.DiagramViewport(config);
		this.nodeMover = new window.DiagramNodeMover(this.layoutStore);
		this.renderer = new window.MermaidRenderer(config, (wrapper) => this.bindControls(wrapper));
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

	configureMermaid(appMermaidTheme, style = this.diagramStyle) {
		this.renderer.configureMermaid(appMermaidTheme, style);
	}

	async renderInContainer(container, options = { lazy: true }) {
		return this.renderer.renderInContainer(container, options);
	}

	async renderAllPending(container) {
		return this.renderer.renderAllPending(container);
	}

	async rerenderForTheme(container, mermaidTheme) {
		return this.renderer.rerenderForTheme(container, mermaidTheme);
	}

	bindControls(wrapper) {
		const viewportEl = wrapper.querySelector(".diagram-viewport");
		const mermaidEl = viewportEl?.querySelector(".mermaid");
		const svg = viewportEl?.querySelector("svg");
		if (!svg || !mermaidEl) return;

		if (this.diagramStyle === "sketch") {
			window.DiagramSketchStyler.apply(svg);
		}
		this.nodeMover.init(wrapper, svg);
		this.viewport.bindControls(wrapper, svg, mermaidEl, viewportEl);
		document.dispatchEvent(new CustomEvent("mdviewer:diagram-status-refresh"));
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
window.DiagramEngine = DiagramEngine;
