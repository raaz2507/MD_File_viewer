/**
 * Manages diagram viewport zoom, pan, fullscreen, code-panel toggle, and toolbar controls (SRP).
 */
class DiagramViewport {
	constructor(config) {
		this.config = config;
	}

	bindControls(wrapper, svg, mermaidEl, viewport) {
		const slider = wrapper.querySelector(".scale-slider");
		const scaleLabel = wrapper.querySelector(".scale-label");
		const btnFullscreen = wrapper.querySelector(".btn-fullscreen");
		const btnFullscreenClose = wrapper.querySelector(".btn-fullscreen-close");
		svg.style.transform = "scale(1)";
		mermaidEl.style.width = "";
		mermaidEl.style.height = "";
		const vb = svg.viewBox?.baseVal;
		const baseRect = svg.getBoundingClientRect();
		const baseWidth = (vb && vb.width > 0 ? vb.width : 0) || baseRect.width || (svg.getBBox ? svg.getBBox().width : svg.clientWidth);
		const baseHeight = (vb && vb.height > 0 ? vb.height : 0) || baseRect.height || (svg.getBBox ? svg.getBBox().height : svg.clientHeight);
		wrapper._baseWidth = baseWidth;
		wrapper._baseHeight = baseHeight;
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

		const getA4MaxScale = (a4Page) => {
			if (!a4Page || baseWidth <= 0 || baseHeight <= 0) return this.config.maxScale;
			const cs = getComputedStyle(a4Page);
			const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
			const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
			const isRotated = wrapper.classList.contains("print-rotate-90");
			const captionEl = a4Page.querySelector(":scope > .doc-caption");
			const captionW = isRotated && captionEl ? (captionEl.getBoundingClientRect().width || 24) + 12 : 0;
			const maxW = Math.max(80, ((a4Page.clientWidth - padX) || viewport.clientWidth) - captionW);
			const maxH = Math.max(120, (a4Page.clientHeight - padY - 70) || 400);
			const effW = isRotated ? baseHeight : baseWidth;
			const effH = isRotated ? baseWidth : baseHeight;
			const fitScale = Math.min(maxW / effW, maxH / effH, this.config.maxScale);
			return Math.max(this.config.minScale, fitScale);
		};

		const applyScale = (nextScale) => {
			const a4Page = wrapper.closest(".a4-page");
			const inA4 = Boolean(a4Page && !wrapper.classList.contains("is-fullscreen"));
			const isRotated = inA4 && wrapper.classList.contains("print-rotate-90");
			const maxScale = inA4 ? getA4MaxScale(a4Page) : this.config.maxScale;
			slider.max = String(Math.round(maxScale * 100));

			currentScale = Math.max(this.config.minScale, Math.min(maxScale, nextScale));
			const pct = Math.round(currentScale * 100);
			slider.value = String(pct);
			scaleLabel.textContent = `${pct}%`;

			if (inA4) {
				if (baseWidth > 0 && baseHeight > 0) {
					svg.style.width = `${Math.round(baseWidth * currentScale)}px`;
					svg.style.height = `${Math.round(baseHeight * currentScale)}px`;
				}
				if (isRotated) {
					svg.style.transform = "rotate(90deg)";
					mermaidEl.style.width = `${Math.ceil(baseHeight * currentScale)}px`;
					mermaidEl.style.height = `${Math.ceil(baseWidth * currentScale)}px`;
				} else {
					svg.style.transform = "";
					mermaidEl.style.width = "";
					mermaidEl.style.height = "";
				}
				return;
			}

			svg.style.width = "";
			svg.style.height = "";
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
		const btnControlsToggle = wrapper.querySelector(".btn-diagram-controls");
		const btnFsQuick = wrapper.querySelector(".btn-diagram-fs-quick");
		const btnControlsClose = wrapper.querySelector(".btn-controls-close");
		const toolbarEl = wrapper.querySelector(".diagram-toolbar");

		const setControlsOpen = (open) => {
			if (open) {
				document.querySelectorAll(".diagram-wrapper.controls-open").forEach((other) => {
					if (other !== wrapper && typeof other._closeControls === "function") {
						other._closeControls();
					}
				});
			}
			wrapper.classList.toggle("controls-open", open);
		};
		wrapper._closeControls = () => setControlsOpen(false);

		const setFullscreen = (enable) => {
			if (enable) setControlsOpen(false);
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
			const a4Page = !isFs ? wrapper.closest(".a4-page") : null;
			if (a4Page) {
				applyScale(getA4MaxScale(a4Page));
				return;
			}
			applyScale(this.computeFitScale(viewport, svg, baseWidth, baseHeight, isFs));
		};

		wrapper.querySelector(".btn-zoom-in").addEventListener("click", () => applyScale(currentScale + this.config.step));
		wrapper.querySelector(".btn-zoom-out").addEventListener("click", () => applyScale(currentScale - this.config.step));
		slider.addEventListener("input", (e) => applyScale(parseFloat(e.target.value) / 100));
		wrapper.querySelector(".btn-reset").addEventListener("click", () => {
			resetPan();
			applyScale(1.0);
		});
		btnControlsToggle?.addEventListener("click", (e) => {
			e.stopPropagation();
			setControlsOpen(!wrapper.classList.contains("controls-open"));
		});
		btnControlsClose?.addEventListener("click", (e) => {
			e.stopPropagation();
			setControlsOpen(false);
		});
		btnFsQuick?.addEventListener("click", (e) => {
			e.stopPropagation();
			setControlsOpen(false);
			setFullscreen(true);
		});

		document.addEventListener("click", (e) => {
			if (!wrapper.classList.contains("controls-open")) return;
			if (toolbarEl?.contains(e.target) || btnControlsToggle?.contains(e.target)) return;
			setControlsOpen(false);
		});

		wrapper.querySelector(".btn-fit").addEventListener("click", () => wrapper._applyFit());
		btnFullscreen?.addEventListener("click", () => setFullscreen(!wrapper.classList.contains("is-fullscreen")));
		btnFullscreenClose?.addEventListener("click", () => setFullscreen(false));
		wrapper.querySelector(".btn-export-svg")?.addEventListener("click", () => window.DiagramExporter.exportSvg(svg));
		wrapper.querySelector(".btn-export-png")?.addEventListener("click", () => window.DiagramExporter.exportPng(svg, baseWidth, baseHeight));
		const btnDrawio = wrapper.querySelector(".btn-open-drawio");
		btnDrawio?.addEventListener("click", async () => {
			const status = await window.DiagramExporter.openInDrawio(wrapper._diagramCode);
			if (status === "copied") {
				const prev = btnDrawio.textContent;
				btnDrawio.textContent = "📋 Copied → Draw.io";
				setTimeout(() => {
					btnDrawio.textContent = prev;
				}, 2500);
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
			const rawCode = (wrapper._diagramCode || "").trim();
			try {
				await navigator.clipboard.writeText(rawCode);
				btnCopyCode.textContent = "✅ Copied";
			} catch {
				btnCopyCode.textContent = "❌ Failed";
			}
			setTimeout(() => {
				btnCopyCode.textContent = "📋 Copy";
			}, 1500);
		});

		document.addEventListener("keydown", (e) => {
			if (e.key !== "Escape") return;
			if (wrapper.classList.contains("is-fullscreen")) {
				setFullscreen(false);
			} else if (wrapper.classList.contains("controls-open")) {
				setControlsOpen(false);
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
			if (wrapper.classList.contains("move-mode-active") && e.target.closest('g.node, g[id^="entity-"], g.classGroup, g.statediagram-state, g.mindmap-node')) return;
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
window.DiagramViewport = DiagramViewport;
