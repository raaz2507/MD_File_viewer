/**
 * Renders Mermaid diagrams and manages interactive zoom/fit controls (SRP + DRY).
 */
class DiagramEngine {
	constructor(config) {
		this.config = config;
	}

	configureMermaid(mermaidTheme) {
		if (typeof mermaid === "undefined") return;
		mermaid.initialize({
			startOnLoad: false,
			theme: mermaidTheme,
			securityLevel: "loose",
			flowchart: { useMaxWidth: false, htmlLabels: true },
			sequence: { useMaxWidth: false },
			class: { useMaxWidth: false },
			er: { useMaxWidth: false },
			state: { useMaxWidth: false },
			gantt: { useMaxWidth: true, barHeight: 24, barGap: 6, topPadding: 50, leftPadding: 150, fontSize: 12 }
		});
	}

	async renderInContainer(container) {
		const codeBlocks = container.querySelectorAll("pre code.language-mermaid");
		codeBlocks.forEach((codeEl, idx) => {
			const wrapper = this.createDiagramWrapper(codeEl.textContent, idx);
			codeEl.parentElement.replaceWith(wrapper);
		});

		if (codeBlocks.length === 0 || typeof mermaid === "undefined") return;

		try {
			await mermaid.run({ querySelector: ".mermaid" });
		} catch (err) {
			console.warn("Mermaid rendering notice:", err);
		}

		container.querySelectorAll(".diagram-wrapper").forEach((wrapper) => this.bindControls(wrapper));
	}

	createDiagramWrapper(diagramCode, idx) {
		const wrapper = document.createElement("div");
		wrapper.className = "diagram-wrapper";
		wrapper.innerHTML = `
			<button class="btn-fullscreen-close" type="button" title="Close Fullscreen (Esc)" aria-label="Close Fullscreen">✕</button>
			<div class="diagram-toolbar">
				<span class="controls-title">📊 Interactive Diagram Controls</span>
				<div class="btn-group">
					<button class="btn-zoom-out" title="Zoom Out" aria-label="Zoom Out">➖</button>
					<input type="range" class="scale-slider" min="${this.config.minScale * 100}" max="${this.config.maxScale * 100}" value="100" title="Diagram Scale">
					<span class="scale-label">100%</span>
					<button class="btn-zoom-in" title="Zoom In" aria-label="Zoom In">➕</button>
					<button class="btn-fit" title="Fit to Screen" aria-label="Fit to Screen"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/><rect x="7" y="7" width="10" height="10" rx="1"/></svg></button>
					<button class="btn-reset" title="Actual Size (100%)">1:1</button>
					<button class="btn-export-svg" title="Download Diagram as SVG">⬇ SVG</button>
					<button class="btn-export-png" title="Download Diagram as PNG">⬇ PNG</button>
					<button class="btn-fullscreen" title="Toggle Fullscreen (Esc to exit)">⛶ Fullscreen</button>
				</div>
			</div>
			<div class="diagram-viewport">
				<div class="mermaid" id="mermaid-diagram-${Date.now()}-${idx}"></div>
			</div>
		`;
		wrapper.querySelector(".mermaid").textContent = diagramCode;
		return wrapper;
	}

	bindControls(wrapper) {
		const viewport = wrapper.querySelector(".diagram-viewport");
		const mermaidEl = viewport.querySelector(".mermaid");
		const svg = viewport.querySelector("svg");
		if (!svg || !mermaidEl) return;

		const slider = wrapper.querySelector(".scale-slider");
		const scaleLabel = wrapper.querySelector(".scale-label");
		const btnFullscreen = wrapper.querySelector(".btn-fullscreen");
		const btnFullscreenClose = wrapper.querySelector(".btn-fullscreen-close");
		svg.style.transform = "scale(1)";
		const baseRect = svg.getBoundingClientRect();
		const baseWidth = baseRect.width || (svg.getBBox ? svg.getBBox().width : svg.clientWidth);
		const baseHeight = baseRect.height || (svg.getBBox ? svg.getBBox().height : svg.clientHeight);
		let currentScale = 1.0;
		let panX = 0;
		let panY = 0;

		const clampPan = (x, y) => {
			const scaledW = (baseWidth || svg.clientWidth) * currentScale;
			const scaledH = (baseHeight || svg.clientHeight) * currentScale;
			const margin = 120;
			const maxPanX = Math.max(60, (viewport.clientWidth + scaledW) / 2 - margin);
			const maxPanY = Math.max(60, (viewport.clientHeight + scaledH) / 2 - margin);
			return {
				x: Math.max(-maxPanX, Math.min(maxPanX, x)),
				y: Math.max(-maxPanY, Math.min(maxPanY, y))
			};
		};

		const setPan = (x, y) => {
			const clamped = clampPan(x, y);
			panX = clamped.x;
			panY = clamped.y;
			mermaidEl.style.transform = `translate(${panX}px, ${panY}px)`;
		};

		const resetPan = () => {
			panX = 0;
			panY = 0;
			mermaidEl.style.transform = "";
		};

		const applyScale = (nextScale) => {
			currentScale = Math.max(this.config.minScale, Math.min(this.config.maxScale, nextScale));
			const pct = Math.round(currentScale * 100);
			slider.value = String(pct);
			scaleLabel.textContent = `${pct}%`;
			svg.style.transform = `scale(${currentScale})`;
			if (baseWidth > 0 && baseHeight > 0) {
				mermaidEl.style.width = `${Math.ceil(baseWidth * currentScale)}px`;
				mermaidEl.style.height = `${Math.ceil(baseHeight * currentScale)}px`;
			}
			if (wrapper.classList.contains("is-fullscreen") && (panX !== 0 || panY !== 0)) {
				setPan(panX, panY);
			}
		};

		const placeholder = document.createComment("diagram-placeholder");

		const setFullscreen = (enable) => {
			resetPan();
			if (enable) {
				wrapper.parentNode?.insertBefore(placeholder, wrapper);
				document.body.appendChild(wrapper);
				wrapper.classList.add("is-fullscreen");
			} else {
				wrapper.classList.remove("is-fullscreen");
				if (placeholder.parentNode) {
					placeholder.parentNode.replaceChild(wrapper, placeholder);
				}
			}
			if (btnFullscreen) btnFullscreen.textContent = enable ? "✕ Exit" : "⛶ Fullscreen";
			requestAnimationFrame(() => wrapper._applyFit());
		};

		wrapper._applyFit = () => {
			resetPan();
			const isFs = wrapper.classList.contains("is-fullscreen");
			applyScale(this.computeFitScale(viewport, svg, baseWidth, baseHeight, isFs));
		};
		wrapper.querySelector(".btn-zoom-in").addEventListener("click", () => applyScale(currentScale + this.config.step));
		wrapper.querySelector(".btn-zoom-out").addEventListener("click", () => applyScale(currentScale - this.config.step));
		slider.addEventListener("input", (e) => applyScale(parseFloat(e.target.value) / 100));
		wrapper.querySelector(".btn-reset").addEventListener("click", () => {
			resetPan();
			applyScale(1.0);
		});
		wrapper.querySelector(".btn-fit").addEventListener("click", () => wrapper._applyFit());
		btnFullscreen?.addEventListener("click", () => setFullscreen(!wrapper.classList.contains("is-fullscreen")));
		btnFullscreenClose?.addEventListener("click", () => setFullscreen(false));
		wrapper.querySelector(".btn-export-svg")?.addEventListener("click", () => this.exportSvg(svg));
		wrapper.querySelector(".btn-export-png")?.addEventListener("click", () => this.exportPng(svg, baseWidth, baseHeight));

		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape" && wrapper.classList.contains("is-fullscreen")) {
				setFullscreen(false);
			}
		});

		viewport.addEventListener("wheel", (e) => {
			const isFullscreen = wrapper.classList.contains("is-fullscreen");
			if (!isFullscreen && !e.ctrlKey && !e.metaKey) return;
			e.preventDefault();
			const delta = e.deltaY < 0 ? this.config.step : -this.config.step;
			applyScale(currentScale + delta);
		}, { passive: false });

		let isDragging = false;
		let startX = 0;
		let startY = 0;
		let startPanX = 0;
		let startPanY = 0;
		let startScrollLeft = 0;
		let startScrollTop = 0;

		viewport.addEventListener("mousedown", (e) => {
			if (e.button !== 0) return;
			e.preventDefault();
			isDragging = true;
			startX = e.clientX;
			startY = e.clientY;
			startPanX = panX;
			startPanY = panY;
			startScrollLeft = viewport.scrollLeft;
			startScrollTop = viewport.scrollTop;
			viewport.classList.add("is-panning");
		});

		window.addEventListener("mousemove", (e) => {
			if (!isDragging) return;
			const dx = e.clientX - startX;
			const dy = e.clientY - startY;
			if (wrapper.classList.contains("is-fullscreen")) {
				setPan(startPanX + dx, startPanY + dy);
			} else {
				viewport.scrollLeft = startScrollLeft - dx;
				viewport.scrollTop = startScrollTop - dy;
			}
		});

		window.addEventListener("mouseup", () => {
			if (!isDragging) return;
			isDragging = false;
			viewport.classList.remove("is-panning");
		});

		setTimeout(() => wrapper._applyFit(), 80);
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

	serializeCleanSvg(svg) {
		const clone = svg.cloneNode(true);
		clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
		clone.style.transform = "";
		return new XMLSerializer().serializeToString(clone);
	}

	triggerDownload(href, filename) {
		const link = document.createElement("a");
		link.href = href;
		link.download = filename;
		document.body.appendChild(link);
		link.click();
		link.remove();
	}

	exportSvg(svg) {
		const svgText = this.serializeCleanSvg(svg);
		const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		this.triggerDownload(url, `diagram-${Date.now()}.svg`);
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	exportPng(svg, baseWidth, baseHeight) {
		const width = Math.ceil(baseWidth || svg.clientWidth || 800);
		const height = Math.ceil(baseHeight || svg.clientHeight || 600);
		const svgText = this.serializeCleanSvg(svg);
		const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;

		const img = new Image();
		img.onload = () => {
			const scale = 2;
			const canvas = document.createElement("canvas");
			canvas.width = width * scale;
			canvas.height = height * scale;
			const ctx = canvas.getContext("2d");
			if (!ctx) return;
			ctx.scale(scale, scale);
			ctx.drawImage(img, 0, 0, width, height);
			try {
				this.triggerDownload(canvas.toDataURL("image/png"), `diagram-${Date.now()}.png`);
			} catch {
				this.exportSvg(svg);
			}
		};
		img.src = svgDataUrl;
	}
}
window.DiagramEngine = DiagramEngine;
