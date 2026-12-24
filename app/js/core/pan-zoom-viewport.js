/**
 * Shared Pan, Zoom, Fullscreen, and Controls Overlay controller (DRY + SRP).
 * Used by both DiagramViewport and MarkdownImageViewer.
 */
export const PanZoomViewport = Object.freeze({
	attach({
		wrapper,
		viewport,
		panTarget,
		config,
		getBaseSize,
		onScale,
		shouldIgnoreDrag,
		extraFullscreenLabel
	}) {
		const slider = wrapper.querySelector(".scale-slider");
		const scaleLabel = wrapper.querySelector(".scale-label");
		const btnFullscreen = wrapper.querySelector(".btn-fullscreen");
		const btnFullscreenClose = wrapper.querySelector(".btn-fullscreen-close");
		const btnControlsToggle = wrapper.querySelector(".btn-diagram-controls");
		const btnFsQuick = wrapper.querySelector(".btn-diagram-fs-quick");
		const btnControlsClose = wrapper.querySelector(".btn-controls-close");
		const toolbarEl = wrapper.querySelector(".diagram-toolbar");

		let currentScale = 1.0;
		let panX = 0;
		let panY = 0;

		const clampPan = (x, y) => {
			const { width: baseW, height: baseH } = getBaseSize();
			const scaledW = (baseW || 1) * currentScale;
			const scaledH = (baseH || 1) * currentScale;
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
			panTarget.style.transform = `translate(${panX}px, ${panY}px)`;
		};

		const resetPan = () => {
			panX = 0;
			panY = 0;
			panTarget.style.transform = "";
		};

		const applyScale = (nextScale, maxScaleOverride = null) => {
			const maxScale = maxScaleOverride ?? config.maxScale;
			if (slider) slider.max = String(Math.round(maxScale * 100));
			currentScale = Math.max(config.minScale, Math.min(maxScale, nextScale));
			const pct = Math.round(currentScale * 100);
			if (slider) slider.value = String(pct);
			if (scaleLabel) scaleLabel.textContent = `${pct}%`;

			onScale?.(currentScale);
			if (wrapper.classList.contains("is-fullscreen") && (panX !== 0 || panY !== 0)) {
				setPan(panX, panY);
			}
		};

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

		const placeholder = document.createComment("viewport-placeholder");
		const setFullscreen = (enable) => {
			if (enable) setControlsOpen(false);
			resetPan();
			if (enable) {
				wrapper.parentNode?.insertBefore(placeholder, wrapper);
				document.body.appendChild(wrapper);
				wrapper.classList.add("is-fullscreen");
				viewport.style.touchAction = "none";
			} else {
				wrapper.classList.remove("is-fullscreen");
				viewport.style.touchAction = "";
				if (placeholder.parentNode) {
					placeholder.parentNode.replaceChild(wrapper, placeholder);
				}
			}
			if (btnFullscreen) {
				btnFullscreen.textContent = enable ? "✕ Exit" : (extraFullscreenLabel || "⛶ Fullscreen");
			}
			requestAnimationFrame(() => wrapper._applyFit?.());
		};

		wrapper.querySelector(".btn-zoom-in")?.addEventListener("click", () => applyScale(currentScale + config.step));
		wrapper.querySelector(".btn-zoom-out")?.addEventListener("click", () => applyScale(currentScale - config.step));
		slider?.addEventListener("input", (e) => applyScale(parseFloat(e.target.value) / 100));
		wrapper.querySelector(".btn-reset")?.addEventListener("click", () => {
			resetPan();
			applyScale(1.0);
		});
		wrapper.querySelector(".btn-fit")?.addEventListener("click", () => wrapper._applyFit?.());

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
		btnFullscreen?.addEventListener("click", () => setFullscreen(!wrapper.classList.contains("is-fullscreen")));
		btnFullscreenClose?.addEventListener("click", () => setFullscreen(false));

		document.addEventListener("click", (e) => {
			if (!wrapper.classList.contains("controls-open")) return;
			if (toolbarEl?.contains(e.target) || btnControlsToggle?.contains(e.target)) return;
			setControlsOpen(false);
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
			const delta = e.deltaY < 0 ? config.step : -config.step;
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
			if (shouldIgnoreDrag?.(e)) return;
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

		let pinchStartDist = 0;
		let pinchStartScale = 1;
		let isTouchPanning = false;
		let touchStartX = 0;
		let touchStartY = 0;
		let touchStartPanX = 0;
		let touchStartPanY = 0;

		const getTouchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

		viewport.addEventListener("touchstart", (e) => {
			if (e.touches.length === 2) {
				isTouchPanning = false;
				pinchStartDist = getTouchDist(e.touches[0], e.touches[1]);
				pinchStartScale = currentScale;
				e.preventDefault();
			} else if (e.touches.length === 1) {
				if (shouldIgnoreDrag?.(e)) return;
				if (!wrapper.classList.contains("is-fullscreen")) return;
				isTouchPanning = true;
				touchStartX = e.touches[0].clientX;
				touchStartY = e.touches[0].clientY;
				touchStartPanX = panX;
				touchStartPanY = panY;
			}
		}, { passive: false });

		viewport.addEventListener("touchmove", (e) => {
			if (e.touches.length === 2 && pinchStartDist > 0) {
				e.preventDefault();
				const dist = getTouchDist(e.touches[0], e.touches[1]);
				applyScale(pinchStartScale * (dist / pinchStartDist));
			} else if (e.touches.length === 1 && isTouchPanning && wrapper.classList.contains("is-fullscreen")) {
				e.preventDefault();
				const dx = e.touches[0].clientX - touchStartX;
				const dy = e.touches[0].clientY - touchStartY;
				setPan(touchStartPanX + dx, touchStartPanY + dy);
			}
		}, { passive: false });

		const endTouch = (e) => {
			if (e.touches.length < 2) pinchStartDist = 0;
			if (e.touches.length === 0) isTouchPanning = false;
		};
		viewport.addEventListener("touchend", endTouch);
		viewport.addEventListener("touchcancel", endTouch);

		return { applyScale, getScale: () => currentScale, resetPan, setFullscreen };
	}
});
