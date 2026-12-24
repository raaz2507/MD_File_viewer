import { MDViewerConfig } from "../config.js";
import { MDVStorageUtils } from "./storage-utils.js";

/**
 * MS Word-style drag-to-resize for diagrams and images (.diagram-wrapper),
 * storing percentage width so sizing works across Web, A4 Sheet, and Print/PDF (SRP + DRY).
 */
export class MediaResizer {
	static get storageKey() {
		return MDViewerConfig?.storage?.mediaSizes || "mdv_media_sizes";
	}

	static getSavedWidthPct(mediaKey) {
		if (!mediaKey) return null;
		const all = MDVStorageUtils.getJson(this.storageKey, {});
		const val = all?.[MDVStorageUtils.getDocKey()]?.[mediaKey];
		return typeof val === "number" && Number.isFinite(val) ? Math.max(15, Math.min(100, val)) : null;
	}

	static saveWidthPct(mediaKey, widthPct) {
		if (!mediaKey) return;
		const all = MDVStorageUtils.getJson(this.storageKey, {});
		const docKey = MDVStorageUtils.getDocKey();
		if (!all[docKey]) all[docKey] = {};
		if (widthPct === null || widthPct === undefined) {
			delete all[docKey][mediaKey];
			if (Object.keys(all[docKey]).length === 0) delete all[docKey];
		} else {
			all[docKey][mediaKey] = Math.round(Math.max(15, Math.min(100, widthPct)) * 10) / 10;
		}
		MDVStorageUtils.setJson(this.storageKey, all);
	}

	static getContentWidth(wrapper) {
		const isFs = wrapper.classList.contains("is-fullscreen");
		const a4Page = !isFs ? wrapper.closest(".a4-page") : null;
		if (a4Page) {
			const cs = getComputedStyle(a4Page);
			const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
			return Math.max(120, a4Page.clientWidth - padX);
		}
		const docContainer = wrapper.closest("#doc-container") || wrapper.parentElement;
		if (docContainer) {
			const cs = getComputedStyle(docContainer);
			const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
			return Math.max(120, docContainer.clientWidth - padX);
		}
		return Math.max(120, wrapper.clientWidth || 720);
	}

	static getA4PageScale(wrapper) {
		const a4Page = !wrapper.classList.contains("is-fullscreen") ? wrapper.closest(".a4-page") : null;
		if (!a4Page || !a4Page.offsetWidth) return 1;
		return Math.max(0.2, a4Page.getBoundingClientRect().width / a4Page.offsetWidth);
	}

	/**
	 * Attaches MS Word-style bounding box + corner/edge resize handles synced to the actual diagram/image.
	 */
	static attach({ wrapper, mediaKey, getBaseSize, ctrl, config, onAfterResize }) {
		if (!wrapper || !ctrl) return null;

		let handlesLayer = wrapper.querySelector(".media-resize-handles");
		if (!handlesLayer) {
			handlesLayer = document.createElement("div");
			handlesLayer.className = "media-resize-handles";
			handlesLayer.innerHTML = `
				<span class="media-resize-handle handle-nw" data-dir="nw" title="Drag to resize (Double-click to reset)"></span>
				<span class="media-resize-handle handle-ne" data-dir="ne" title="Drag to resize (Double-click to reset)"></span>
				<span class="media-resize-handle handle-sw" data-dir="sw" title="Drag to resize (Double-click to reset)"></span>
				<span class="media-resize-handle handle-se" data-dir="se" title="Drag to resize (Double-click to reset)"></span>
				<span class="media-resize-handle handle-w" data-dir="w" title="Drag to resize (Double-click to reset)"></span>
				<span class="media-resize-handle handle-e" data-dir="e" title="Drag to resize (Double-click to reset)"></span>
				<span class="media-resize-badge" hidden></span>
			`;
			wrapper.appendChild(handlesLayer);
		}

		const isWrapperRotated = () =>
			Boolean(wrapper.closest(".a4-page")) &&
			(wrapper.classList.contains("print-rotate-90") || wrapper.classList.contains("print-rotate-neg90"));

		const syncBox = () => {
			if (wrapper.classList.contains("is-fullscreen")) return;
			const targetEl = wrapper.querySelector(".image-stage") || wrapper.querySelector(".mermaid svg") || wrapper.querySelector(".mermaid");
			const viewportEl = wrapper.querySelector(".diagram-viewport");
			if (!targetEl || viewportEl?.hidden) {
				handlesLayer.style.display = "none";
				return;
			}
			const wRect = wrapper.getBoundingClientRect();
			const tRect = targetEl.getBoundingClientRect();
			if (tRect.width <= 0 || tRect.height <= 0) {
				handlesLayer.style.display = "none";
				return;
			}
			handlesLayer.style.display = "";
			const s = this.getA4PageScale(wrapper);
			handlesLayer.style.left = `${(tRect.left - wRect.left) / s}px`;
			handlesLayer.style.top = `${(tRect.top - wRect.top) / s}px`;
			handlesLayer.style.width = `${tRect.width / s}px`;
			handlesLayer.style.height = `${tRect.height / s}px`;
		};

		const applyWidthPct = (widthPct) => {
			const { width: baseW, height: baseH } = getBaseSize();
			const rotated = isWrapperRotated();
			const visualBaseW = rotated ? baseH : baseW;
			if (!visualBaseW || visualBaseW <= 0) return false;
			const contentW = this.getContentWidth(wrapper);
			const targetPx = (widthPct / 100) * contentW;
			const minS = config?.minScale || 0.1;
			const maxS = config?.maxScale || 5.0;
			const scale = Math.max(minS, Math.min(maxS, targetPx / visualBaseW));
			ctrl.applyScale(scale, scale);
			wrapper.dataset.customWidthPct = String(widthPct);
			wrapper.classList.add("has-custom-size");
			syncBox();
			return true;
		};

		const clearCustomSize = () => {
			delete wrapper.dataset.customWidthPct;
			wrapper.classList.remove("has-custom-size");
			this.saveWidthPct(mediaKey, null);
		};

		const savedPct = this.getSavedWidthPct(mediaKey);
		if (savedPct !== null) {
			applyWidthPct(savedPct);
		}
		requestAnimationFrame(syncBox);

		const badge = handlesLayer.querySelector(".media-resize-badge");
		if (handlesLayer.dataset.resizeBound === "true") {
			wrapper._applySavedSize = () => {
				const pct = this.getSavedWidthPct(mediaKey);
				return pct !== null ? applyWidthPct(pct) : false;
			};
			wrapper._clearCustomSize = clearCustomSize;
			wrapper._syncResizeBox = syncBox;
			return { applyWidthPct, clearCustomSize, syncBox };
		}
		handlesLayer.dataset.resizeBound = "true";

		wrapper.addEventListener("pointerenter", syncBox);
		wrapper.addEventListener("pointerdown", (e) => {
			if (e.pointerType !== "touch" || wrapper.classList.contains("is-fullscreen")) return;
			if (e.target.closest(".diagram-toolbar, .diagram-corner-actions, .media-resize-handle")) return;
			document.querySelectorAll(".diagram-wrapper.is-resize-selected").forEach((other) => {
				if (other !== wrapper) other.classList.remove("is-resize-selected");
			});
			wrapper.classList.add("is-resize-selected");
			syncBox();
		});
		if (!document._mdvResizeOutsideBound) {
			document._mdvResizeOutsideBound = true;
			document.addEventListener("pointerdown", (e) => {
				if (e.pointerType !== "touch") return;
				if (e.target.closest(".diagram-wrapper")) return;
				document.querySelectorAll(".diagram-wrapper.is-resize-selected").forEach((el) => {
					el.classList.remove("is-resize-selected");
				});
			});
		}

		const updateBadge = (pct, wPx, hPx) => {
			if (!badge) return;
			badge.hidden = false;
			badge.textContent = `${Math.round(pct)}% · ${Math.round(wPx)}×${Math.round(hPx)}px`;
		};

		const cursorMap = {
			nw: "nwse-resize",
			se: "nwse-resize",
			ne: "nesw-resize",
			sw: "nesw-resize",
			e: "ew-resize",
			w: "ew-resize"
		};

		handlesLayer.querySelectorAll(".media-resize-handle").forEach((handle) => {
			handle.addEventListener("dblclick", (e) => {
				e.stopPropagation();
				clearCustomSize();
				wrapper._applyFit?.();
				requestAnimationFrame(syncBox);
				document.dispatchEvent(new CustomEvent("mdviewer:diagram-status-refresh"));
				if (wrapper.closest("#doc-container.a4-view-active")) {
					document.dispatchEvent(new CustomEvent("mdviewer:a4-repaginate"));
				}
			});

			handle.addEventListener("pointerdown", (e) => {
				if (e.button !== 0 || wrapper.classList.contains("is-fullscreen")) {
					return;
				}
				e.preventDefault();
				e.stopPropagation();

				const { width: baseW, height: baseH } = getBaseSize();
				const rotated = isWrapperRotated();
				const visualBaseW = rotated ? baseH : baseW;
				const visualBaseH = rotated ? baseW : baseH;
				if (!visualBaseW || visualBaseW <= 0) return;

				const dir = handle.dataset.dir || "se";
				const isLeft = dir === "w" || dir === "sw" || dir === "nw";
				const contentW = this.getContentWidth(wrapper);
				const pageScale = this.getA4PageScale(wrapper);
				const viewportEl = wrapper.querySelector(".diagram-viewport");
				const isCentered = viewportEl ? getComputedStyle(viewportEl).textAlign === "center" : true;
				const factor = isCentered ? 2 : 1;

				const startX = e.clientX;
				const curScale = ctrl.getScale ? ctrl.getScale() : 1;
				const startW = visualBaseW * curScale;
				let latestPct = Math.max(15, Math.min(100, (startW / contentW) * 100));

				const prevBodyCursor = document.body.style.cursor;
				document.body.style.cursor = cursorMap[dir] || "nwse-resize";
				wrapper.classList.add("is-resizing");
				handle.setPointerCapture?.(e.pointerId);
				syncBox();
				updateBadge(latestPct, startW, visualBaseH * curScale);

				const onMove = (ev) => {
					const rawDx = (ev.clientX - startX) / pageScale;
					const signedDx = isLeft ? -rawDx : rawDx;
					const nextW = Math.max(contentW * 0.15, Math.min(contentW, startW + signedDx * factor));
					latestPct = Math.max(15, Math.min(100, (nextW / contentW) * 100));
					applyWidthPct(latestPct);
					const nextScale = ctrl.getScale ? ctrl.getScale() : (nextW / visualBaseW);
					updateBadge(latestPct, visualBaseW * nextScale, visualBaseH * nextScale);
				};

				const onUp = () => {
					window.removeEventListener("pointermove", onMove);
					window.removeEventListener("pointerup", onUp);
					window.removeEventListener("pointercancel", onUp);
					document.body.style.cursor = prevBodyCursor;
					wrapper.classList.remove("is-resizing");
					if (badge) badge.hidden = true;
					this.saveWidthPct(mediaKey, latestPct);
					syncBox();
					onAfterResize?.(latestPct);
					document.dispatchEvent(new CustomEvent("mdviewer:diagram-status-refresh"));
					if (wrapper.closest("#doc-container.a4-view-active")) {
						document.dispatchEvent(new CustomEvent("mdviewer:a4-repaginate"));
					}
				};

				window.addEventListener("pointermove", onMove);
				window.addEventListener("pointerup", onUp);
				window.addEventListener("pointercancel", onUp);
			});
		});

		wrapper._applySavedSize = () => {
			const pct = this.getSavedWidthPct(mediaKey);
			return pct !== null ? applyWidthPct(pct) : false;
		};
		wrapper._clearCustomSize = clearCustomSize;
		wrapper._syncResizeBox = syncBox;

		return { applyWidthPct, clearCustomSize, syncBox };
	}
}
