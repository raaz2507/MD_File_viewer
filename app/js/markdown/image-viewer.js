import { PanZoomViewport } from "../core/pan-zoom-viewport.js";
import { MediaResizer } from "../core/media-resizer.js";

/**
 * Wraps Markdown images in an interactive Mermaid-style viewport with
 * zoom, pan, fit, 1:1, download, and fullscreen controls (SRP + DRY).
 */
export class MarkdownImageViewer {
	constructor(config) {
		this.config = config || {
			minScale: 0.1,
			maxScale: 5.0,
			step: 0.15,
			fitMin: 0.15,
			fitMax: 1.0,
			viewportPadding: 40
		};
	}

	enhance(container, resolveImageUrl) {
		if (!container) return;
		Array.from(container.querySelectorAll("img")).forEach((img, idx) => {
			if (img.closest(".diagram-wrapper, .katex")) return;
			const rawSrc = img.getAttribute("src") || "";
			if (typeof resolveImageUrl === "function") {
				const resolved = resolveImageUrl(rawSrc);
				if (resolved && resolved !== rawSrc) img.src = resolved;
			}

			const notifyA4Repaginate = () => {
				if (container.classList.contains("a4-view-active")) {
					document.dispatchEvent(new CustomEvent("mdviewer:a4-repaginate"));
				}
			};

			const attachWhenReady = () => {
				if (!img.isConnected || img.closest(".diagram-wrapper")) return;
				const natW = img.naturalWidth || 0;
				const natH = img.naturalHeight || 0;
				if (natW === 0 || natH === 0) return;

				const parentEl = img.parentElement;
				const inlineContainer = img.closest("p, div, li, td, th");
				const hasSiblingImages = inlineContainer && inlineContainer.querySelectorAll("img").length > 1;
				const hasInlineText = parentEl && (parentEl.textContent || "").trim().length > 0;
				const isInlineBadge =
					Boolean(img.closest("a")) ||
					hasSiblingImages ||
					(natW <= 32 && natH <= 32 && hasInlineText) ||
					(natH <= 44 && hasInlineText);
				if (isInlineBadge) return;

				this.wrapImage(img, idx, rawSrc);
				notifyA4Repaginate();
			};

			const renderBrokenCard = () => {
				if (!img.isConnected || img.closest(".diagram-wrapper, .image-error-card")) return;
				const card = document.createElement("div");
				card.className = "image-error-card";
				const altText = (img.getAttribute("alt") || "").trim();
				const isRelative = rawSrc && !/^(?:https?:|data:|blob:|file:)/i.test(rawSrc);

				const titleEl = document.createElement("div");
				titleEl.className = "image-error-title";
				titleEl.textContent = `⚠️ Image not loaded${altText ? `: ${altText}` : ""}`;

				const pathEl = document.createElement("div");
				pathEl.className = "image-error-path";
				pathEl.textContent = rawSrc || "(empty src)";
				card.append(titleEl, pathEl);

				if (isRelative) {
					const hintEl = document.createElement("div");
					hintEl.className = "image-error-hint";
					hintEl.textContent = "Tip: Use 📂 Folder to open the folder containing local images.";
					card.appendChild(hintEl);
				}

				const parent = img.parentElement;
				if (parent && parent.tagName === "P" && parent.childNodes.length === 1 && parent.parentNode) {
					parent.parentNode.replaceChild(card, parent);
				} else if (parent) {
					parent.replaceChild(card, img);
				}
				notifyA4Repaginate();
			};

			if (img.complete) {
				if (img.naturalWidth > 0) attachWhenReady();
				else renderBrokenCard();
			} else {
				img.addEventListener("load", attachWhenReady, { once: true });
				img.addEventListener("error", renderBrokenCard, { once: true });
			}
		});
	}

	wrapImage(img, idx, rawSrc) {
		const wrapper = document.createElement("div");
		wrapper.className = "diagram-wrapper image-wrapper";
		wrapper.innerHTML = `
			<button class="btn-fullscreen-close" type="button" title="Close Fullscreen (Esc)" aria-label="Close Fullscreen">✕</button>
			<div class="diagram-corner-actions">
				<button class="btn-diagram-controls" type="button" title="Image Controls" aria-label="Image Controls">⚙️</button>
				<button class="btn-diagram-fs-quick" type="button" title="Fullscreen" aria-label="Fullscreen">⛶</button>
			</div>
			<div class="diagram-toolbar">
				<span class="controls-title">🖼️ Image Controls</span>
				<div class="btn-group">
					<button class="btn-zoom-out" type="button" title="Zoom Out" aria-label="Zoom Out">➖</button>
					<input type="range" class="scale-slider" min="${this.config.minScale * 100}" max="${this.config.maxScale * 100}" value="100" title="Image Scale">
					<span class="scale-label">100%</span>
					<button class="btn-zoom-in" type="button" title="Zoom In" aria-label="Zoom In">➕</button>
					<button class="btn-fit" type="button" title="Fit to Screen" aria-label="Fit to Screen"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/><rect x="7" y="7" width="10" height="10" rx="1"/></svg></button>
					<button class="btn-reset" type="button" title="Actual Size (100%)">1:1</button>
					<button class="btn-download-img" type="button" title="Download Image">⬇ Save</button>
					<button class="btn-fullscreen" type="button" title="Toggle Fullscreen (Esc to exit)">⛶ Fullscreen</button>
				</div>
				<button class="btn-controls-close" type="button" title="Close Controls (Esc)" aria-label="Close Controls">✕</button>
			</div>
			<div class="diagram-viewport image-viewport">
				<div class="image-stage"></div>
			</div>
		`;

		const parent = img.parentElement;
		if (parent && parent.tagName === "P" && parent.childNodes.length === 1 && parent.parentNode) {
			parent.parentNode.replaceChild(wrapper, parent);
		} else if (parent) {
			parent.replaceChild(wrapper, img);
		}

		const viewport = wrapper.querySelector(".diagram-viewport");
		const stage = wrapper.querySelector(".image-stage");
		stage.appendChild(img);

		const baseWidth = img.naturalWidth || img.clientWidth || 1;
		const baseHeight = img.naturalHeight || img.clientHeight || 1;

		const getA4MaxScale = (a4Page) => {
			if (!a4Page || baseWidth <= 0 || baseHeight <= 0) return this.config.maxScale;
			const cs = getComputedStyle(a4Page);
			const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
			const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
			const maxW = Math.max(80, (a4Page.clientWidth - padX) || viewport.clientWidth);
			const maxH = Math.max(120, (a4Page.clientHeight - padY - 70) || 400);
			return Math.max(this.config.minScale, Math.min(1, maxW / baseWidth, maxH / baseHeight));
		};

		const ctrl = PanZoomViewport.attach({
			wrapper,
			viewport,
			panTarget: stage,
			config: this.config,
			getBaseSize: () => ({ width: baseWidth, height: baseHeight }),
			onScale: (scale) => {
				const w = Math.round(baseWidth * scale);
				const h = Math.round(baseHeight * scale);
				img.style.width = `${w}px`;
				img.style.height = `${h}px`;
				stage.style.width = `${w}px`;
				stage.style.height = `${h}px`;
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
			const vw = Math.max(80, viewport.clientWidth - this.config.viewportPadding);
			const vh = Math.max(80, viewport.clientHeight - this.config.viewportPadding);
			const wScale = vw / baseWidth;
			const raw = isFs && vh > 0 ? Math.min(wScale, vh / baseHeight) : wScale;
			const maxFit = isFs ? this.config.maxScale : this.config.fitMax;
			ctrl.applyScale(Math.min(maxFit, Math.max(this.config.fitMin, raw)));
		};

		MediaResizer.attach({
			wrapper,
			mediaKey: `image:${idx}`,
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

		wrapper.querySelector(".btn-download-img")?.addEventListener("click", () => {
			const a = document.createElement("a");
			a.href = img.src;
			a.download = (rawSrc || `image-${idx + 1}.png`).split(/[?#]/)[0].split("/").pop() || "image.png";
			document.body.appendChild(a);
			a.click();
			a.remove();
		});

		wrapper._applyFit();
	}
}
