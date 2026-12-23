import { PanZoomViewport } from "../core/pan-zoom-viewport.js";
import { MediaResizer } from "../core/media-resizer.js";
import { DiagramExporter } from "./diagram-exporter.js";

/**
 * Manages diagram viewport zoom, pan, fullscreen, code-panel toggle, and export controls (SRP + DRY).
 */
export class DiagramViewport {
	constructor(config) {
		this.config = config;
	}

	bindControls(wrapper, svg, mermaidEl, viewport) {
		svg.style.transform = "scale(1)";
		mermaidEl.style.width = "";
		mermaidEl.style.height = "";
		const vb = svg.viewBox?.baseVal;
		const baseRect = svg.getBoundingClientRect();
		const baseWidth = (vb && vb.width > 0 ? vb.width : 0) || baseRect.width || (svg.getBBox ? svg.getBBox().width : svg.clientWidth);
		const baseHeight = (vb && vb.height > 0 ? vb.height : 0) || baseRect.height || (svg.getBBox ? svg.getBBox().height : svg.clientHeight);
		wrapper._baseWidth = baseWidth;
		wrapper._baseHeight = baseHeight;

		const getA4MaxScale = (a4Page) => {
			if (!a4Page || baseWidth <= 0 || baseHeight <= 0) return this.config.maxScale;
			const cs = getComputedStyle(a4Page);
			const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
			const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
			const isRotated = wrapper.classList.contains("print-rotate-90") || wrapper.classList.contains("print-rotate-neg90");
			const captionEl = a4Page.querySelector(":scope > .doc-caption");
			const captionW = isRotated && captionEl ? (captionEl.getBoundingClientRect().width || 24) + 12 : 0;
			const maxW = Math.max(80, ((a4Page.clientWidth - padX) || viewport.clientWidth) - captionW);
			const maxH = Math.max(120, (a4Page.clientHeight - padY - 70) || 400);
			const effW = isRotated ? baseHeight : baseWidth;
			const effH = isRotated ? baseWidth : baseHeight;
			return Math.max(this.config.minScale, Math.min(maxW / effW, maxH / effH, this.config.maxScale));
		};

		const ctrl = PanZoomViewport.attach({
			wrapper,
			viewport,
			panTarget: mermaidEl,
			config: this.config,
			getBaseSize: () => ({ width: baseWidth || svg.clientWidth, height: baseHeight || svg.clientHeight }),
			shouldIgnoreDrag: (e) =>
				wrapper.classList.contains("move-mode-active") &&
				Boolean(e.target.closest('g.node, g[id^="entity-"], g.classGroup, g.statediagram-state, g.mindmap-node')),
			onScale: (scale) => {
				const a4Page = wrapper.closest(".a4-page");
				const inA4 = Boolean(a4Page && !wrapper.classList.contains("is-fullscreen"));
				const isPos90 = inA4 && wrapper.classList.contains("print-rotate-90");
				const isNeg90 = inA4 && wrapper.classList.contains("print-rotate-neg90");
				const isRotated = isPos90 || isNeg90;

				if (inA4) {
					if (baseWidth > 0 && baseHeight > 0) {
						svg.style.width = `${Math.round(baseWidth * scale)}px`;
						svg.style.height = `${Math.round(baseHeight * scale)}px`;
					}
					if (isRotated) {
						svg.style.transform = isNeg90 ? "rotate(-90deg)" : "rotate(90deg)";
						mermaidEl.style.width = `${Math.ceil(baseHeight * scale)}px`;
						mermaidEl.style.height = `${Math.ceil(baseWidth * scale)}px`;
					} else {
						svg.style.transform = "";
						mermaidEl.style.width = "";
						mermaidEl.style.height = "";
					}
					return;
				}

				svg.style.width = "";
				svg.style.height = "";
				svg.style.transform = `scale(${scale})`;
				if (baseWidth > 0 && baseHeight > 0) {
					mermaidEl.style.width = `${Math.ceil(baseWidth * scale)}px`;
					mermaidEl.style.height = `${Math.ceil(baseHeight * scale)}px`;
				}
			}
		});

		wrapper._applyFit = () => {
			ctrl.resetPan();
			const isFs = wrapper.classList.contains("is-fullscreen");
			if (!isFs && wrapper._applySavedSize?.()) {
				return;
			}
			const a4Page = !isFs ? wrapper.closest(".a4-page") : null;
			if (a4Page) {
				const maxA4 = getA4MaxScale(a4Page);
				ctrl.applyScale(maxA4, maxA4);
				return;
			}
			ctrl.applyScale(this.computeFitScale(viewport, svg, baseWidth, baseHeight, isFs));
		};

		MediaResizer.attach({
			wrapper,
			mediaKey: `diagram:${wrapper._diagramIndex ?? 0}`,
			getBaseSize: () => ({ width: baseWidth, height: baseHeight }),
			ctrl,
			config: this.config
		});

		wrapper.querySelector(".btn-fit")?.addEventListener("click", () => {
			wrapper._clearCustomSize?.();
			wrapper._applyFit();
		}, { capture: true });
		wrapper.querySelector(".btn-reset")?.addEventListener("click", () => {
			wrapper._clearCustomSize?.();
		}, { capture: true });

		wrapper.querySelector(".btn-export-svg")?.addEventListener("click", () => DiagramExporter.exportSvg(svg));
		wrapper.querySelector(".btn-export-png")?.addEventListener("click", () => DiagramExporter.exportPng(svg, baseWidth, baseHeight));

		const btnDrawio = wrapper.querySelector(".btn-open-drawio");
		btnDrawio?.addEventListener("click", async () => {
			const status = await DiagramExporter.openInDrawio(wrapper._diagramCode);
			if (status === "copied") {
				const prev = btnDrawio.textContent;
				btnDrawio.textContent = "📋 Copied → Draw.io";
				setTimeout(() => { btnDrawio.textContent = prev; }, 2500);
			}
		});

		const btnToggleCode = wrapper.querySelector(".btn-toggle-code");
		const codePanel = wrapper.querySelector(".diagram-code-panel");
		const btnCopyCode = wrapper.querySelector(".btn-copy-diagram-code");
		btnToggleCode?.addEventListener("click", () => {
			if (!codePanel) return;
			const willShow = codePanel.hidden;
			codePanel.hidden = !willShow;
			viewport.hidden = willShow;
			btnToggleCode.classList.toggle("active", willShow);
		});
		btnCopyCode?.addEventListener("click", async () => {
			try {
				await navigator.clipboard.writeText((wrapper._diagramCode || "").trim());
				btnCopyCode.textContent = "✅ Copied";
			} catch {
				btnCopyCode.textContent = "❌ Failed";
			}
			setTimeout(() => { btnCopyCode.textContent = "📋 Copy"; }, 1500);
		});

		wrapper._applyFit();
	}

	computeFitScale(viewport, svg, baseWidth = 0, baseHeight = 0, isFullscreen = false) {
		const viewportWidth = viewport.clientWidth - this.config.viewportPadding;
		const viewportHeight = viewport.clientHeight - this.config.viewportPadding;
		const svgWidth = baseWidth > 0 ? baseWidth : (svg.getBBox ? svg.getBBox().width : svg.clientWidth);
		const svgHeight = baseHeight > 0 ? baseHeight : (svg.getBBox ? svg.getBBox().height : svg.clientHeight);
		if (svgWidth <= 0 || viewportWidth <= 0) return 1.0;

		const widthScale = viewportWidth / svgWidth;
		const rawScale = isFullscreen && svgHeight > 0 && viewportHeight > 0
			? Math.min(widthScale, viewportHeight / svgHeight)
			: widthScale;
		const maxFit = isFullscreen ? this.config.maxScale : this.config.fitMax;
		return Math.min(maxFit, Math.max(this.config.fitMin, rawScale));
	}

	fitAll(container) {
		container.querySelectorAll(".diagram-wrapper").forEach((wrapper) => {
			if (typeof wrapper._applyFit === "function") wrapper._applyFit();
		});
	}
}
