let pdfjsPromise = null;

async function getPdfJs() {
	if (!pdfjsPromise) {
		pdfjsPromise = Promise.all([
			import("pdfjs-dist"),
			import("pdfjs-dist/build/pdf.worker.min.mjs?worker")
		]).then(([lib, workerMod]) => {
			const WorkerCtor = workerMod?.default;
			if (lib?.GlobalWorkerOptions && WorkerCtor) {
				lib.GlobalWorkerOptions.workerPort = new WorkerCtor();
			}
			return lib;
		});
	}
	return pdfjsPromise;
}

/**
 * Renders local PDF files offline using Vite-bundled Mozilla PDF.js (v6+)
 * with lazy IntersectionObserver page rendering, selectable TextLayer,
 * header-pinned zoom/invert controls, and touch pinch-to-zoom (SRP).
 */
export class PdfViewerController {
	constructor() {
		this.activeDoc = null;
		this.observer = null;
		this.pageTrackObserver = null;
		this.cleanupFns = [];
		this.zoom = 1.0;
		this.invertInDark = false;
	}

	async destroyActive() {
		this.cleanupFns.forEach((fn) => {
			try {
				fn();
			} catch {
				// Ignore cleanup errors.
			}
		});
		this.cleanupFns = [];

		if (this.observer) {
			this.observer.disconnect();
			this.observer = null;
		}
		if (this.pageTrackObserver) {
			this.pageTrackObserver.disconnect();
			this.pageTrackObserver = null;
		}
		if (this.activeDoc) {
			try {
				await this.activeDoc.destroy();
			} catch {
				// Ignore cleanup errors.
			}
			this.activeDoc = null;
		}
	}

	async render(bytes, container, tocList, onStats, onProgress) {
		await this.destroyActive();

		onProgress?.(20, "Loading PDF engine...");
		const pdfjsLib = await getPdfJs();

		onProgress?.(45, "Parsing PDF document...");
		const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
		const loadingTask = pdfjsLib.getDocument({ data });
		loadingTask.onProgress = ({ loaded, total }) => {
			if (total > 0) {
				const pct = 45 + Math.round((loaded / total) * 30);
				onProgress?.(Math.min(75, pct), "Reading PDF structure...");
			}
		};

		const pdfDoc = await loadingTask.promise;
		this.activeDoc = pdfDoc;
		this.zoom = 1.0;

		const numPages = pdfDoc.numPages || 0;
		onStats?.({ pages: numPages });
		onProgress?.(82, `Preparing ${numPages} ${numPages === 1 ? "page" : "pages"}...`);

		const firstPage = numPages > 0 ? await pdfDoc.getPage(1) : null;
		const defaultBaseVp = firstPage ? firstPage.getViewport({ scale: 1 }) : { width: 612, height: 792 };

		container.innerHTML = "";

		const pagesWrap = document.createElement("div");
		pagesWrap.className = "pdf-pages-stack";
		container.appendChild(pagesWrap);

		const headerControls = document.getElementById("pdf-header-controls");
		const pageSummaryEl = document.getElementById("pdf-header-page-summary");
		const zoomLabel = document.getElementById("pdf-header-zoom-label");
		const btnZoomIn = document.getElementById("pdf-btn-zoom-in");
		const btnZoomOut = document.getElementById("pdf-btn-zoom-out");
		const btnFit = document.getElementById("pdf-btn-fit");
		const btnInvert = document.getElementById("pdf-btn-invert");

		if (headerControls) headerControls.hidden = false;
		if (pageSummaryEl) {
			pageSummaryEl.innerHTML = `<span class="mdv-icon mdv-icon--file-pdf" aria-hidden="true"></span> <span>${numPages > 0 ? 1 : 0} / ${numPages}</span>`;
		}

		const syncInvert = () => {
			pagesWrap.classList.toggle("is-inverted", this.invertInDark);
			btnInvert?.classList.toggle("active", this.invertInDark);
			btnInvert?.setAttribute("aria-pressed", String(this.invertInDark));
		};
		syncInvert();

		const computeAvailWidth = () => {
			const rawW = pagesWrap.clientWidth || container.clientWidth || 720;
			return Math.max(240, Math.floor(rawW - 28));
		};

		const renderPageCard = async (card) => {
			if (this.activeDoc !== pdfDoc || card.dataset.rendered === "true" || card.dataset.rendering === "true") {
				return;
			}
			card.dataset.rendering = "true";
			const pageNum = Number(card.dataset.pageNumber);
			const stage = card.querySelector(".pdf-page-stage");
			if (!stage) return;

			try {
				const page = pageNum === 1 && firstPage ? firstPage : await pdfDoc.getPage(pageNum);
				if (this.activeDoc !== pdfDoc) return;

				const availW = computeAvailWidth();
				const dpr = Math.min(2, window.devicePixelRatio || 1);
				const baseVp = page.getViewport({ scale: 1 });
				const cssScale = (availW / baseVp.width) * this.zoom;
				const cssVp = page.getViewport({ scale: cssScale });
				const renderVp = page.getViewport({ scale: cssScale * dpr });

				const stageW = Math.floor(cssVp.width);
				const stageH = Math.floor(cssVp.height);
				stage.style.width = `${stageW}px`;
				stage.style.height = `${stageH}px`;
				stage.style.setProperty("--scale-factor", String(cssScale));

				const canvas = document.createElement("canvas");
				canvas.width = Math.round(renderVp.width);
				canvas.height = Math.round(renderVp.height);
				canvas.style.width = `${stageW}px`;
				canvas.style.height = `${stageH}px`;

				const textLayerDiv = document.createElement("div");
				textLayerDiv.className = "textLayer pdf-text-layer";

				stage.innerHTML = "";
				stage.append(canvas, textLayerDiv);

				const ctx = canvas.getContext("2d");
				if (ctx) {
					await page.render({ canvasContext: ctx, viewport: renderVp }).promise;
				}

				if (this.activeDoc !== pdfDoc) return;

				try {
					const textContent = await page.getTextContent();
					if (typeof pdfjsLib.TextLayer === "function") {
						const textLayer = new pdfjsLib.TextLayer({
							textContentSource: textContent,
							container: textLayerDiv,
							viewport: cssVp
						});
						await textLayer.render();
					}
				} catch {
					// Ignore text layer errors on scanned or image-only PDFs.
				}

				card.dataset.rendered = "true";
			} finally {
				delete card.dataset.rendering;
			}
		};

		const buildLazyPages = () => {
			if (this.activeDoc !== pdfDoc) return;
			if (this.observer) {
				this.observer.disconnect();
				this.observer = null;
			}
			if (this.pageTrackObserver) {
				this.pageTrackObserver.disconnect();
				this.pageTrackObserver = null;
			}

			const availW = computeAvailWidth();
			const estScale = (availW / defaultBaseVp.width) * this.zoom;
			const estW = Math.floor(defaultBaseVp.width * estScale);
			const estH = Math.floor(defaultBaseVp.height * estScale);

			pagesWrap.dataset.zoomed = this.zoom > 1.01 ? "true" : "false";
			if (zoomLabel) zoomLabel.textContent = `${Math.round(this.zoom * 100)}%`;
			pagesWrap.innerHTML = "";
			if (tocList) tocList.innerHTML = "";

			const scrollRoot = container.closest("#doc-scroll-area") || null;
			this.observer = new IntersectionObserver(
				(entries) => {
					entries.forEach((entry) => {
						if (entry.isIntersecting) {
							void renderPageCard(entry.target);
						}
					});
				},
				{ root: scrollRoot, rootMargin: "500px 0px" }
			);

			this.pageTrackObserver = new IntersectionObserver(
				(entries) => {
					let best = null;
					for (const entry of entries) {
						if (entry.isIntersecting && (!best || entry.intersectionRatio > best.intersectionRatio)) {
							best = entry;
						}
					}
					if (best && pageSummaryEl) {
						const p = best.target.dataset.pageNumber || "1";
						pageSummaryEl.innerHTML = `<span class="mdv-icon mdv-icon--file-pdf" aria-hidden="true"></span> <span>${p} / ${numPages}</span>`;
					}
				},
				{ root: scrollRoot, threshold: [0.25, 0.5, 0.75] }
			);

			for (let pageNum = 1; pageNum <= numPages; pageNum++) {
				const card = document.createElement("div");
				card.className = "pdf-page-card";
				card.id = `pdf-page-${pageNum}`;
				card.dataset.pageNumber = String(pageNum);

				const stage = document.createElement("div");
				stage.className = "pdf-page-stage";
				stage.style.width = `${estW}px`;
				stage.style.height = `${estH}px`;
				stage.innerHTML = `<div class="pdf-page-placeholder">Loading page ${pageNum}...</div>`;

				const badge = document.createElement("div");
				badge.className = "pdf-page-badge";
				badge.textContent = `Page ${pageNum} / ${numPages}`;

				card.append(stage, badge);
				pagesWrap.appendChild(card);
				this.observer.observe(card);
				this.pageTrackObserver.observe(card);

				if (tocList) {
					const btn = document.createElement("button");
					btn.type = "button";
					btn.className = "nav-item";
					btn.textContent = `Page ${pageNum}`;
					btn.addEventListener("click", () => {
						card.scrollIntoView({ behavior: "smooth", block: "start" });
					});
					tocList.appendChild(btn);
				}
			}

			const firstCard = pagesWrap.querySelector(".pdf-page-card");
			if (firstCard) void renderPageCard(firstCard);
		};

		const applyZoom = (next) => {
			const clamped = Math.max(0.5, Math.min(3.0, Math.round(next * 100) / 100));
			if (clamped === this.zoom) return;
			this.zoom = clamped;
			buildLazyPages();
		};

		const onZoomIn = () => applyZoom(this.zoom + 0.2);
		const onZoomOut = () => applyZoom(this.zoom - 0.2);
		const onFit = () => applyZoom(1.0);
		const onInvert = () => {
			this.invertInDark = !this.invertInDark;
			syncInvert();
		};

		btnZoomIn?.addEventListener("click", onZoomIn);
		btnZoomOut?.addEventListener("click", onZoomOut);
		btnFit?.addEventListener("click", onFit);
		btnInvert?.addEventListener("click", onInvert);
		this.cleanupFns.push(() => {
			btnZoomIn?.removeEventListener("click", onZoomIn);
			btnZoomOut?.removeEventListener("click", onZoomOut);
			btnFit?.removeEventListener("click", onFit);
			btnInvert?.removeEventListener("click", onInvert);
			if (headerControls) headerControls.hidden = true;
		});

		// Desktop Ctrl + Wheel zoom
		const scrollArea = container.closest("#doc-scroll-area") || container;
		const onWheel = (e) => {
			if (!e.ctrlKey && !e.metaKey) return;
			e.preventDefault();
			const delta = e.deltaY < 0 ? 0.15 : -0.15;
			applyZoom(this.zoom + delta);
		};
		scrollArea.addEventListener("wheel", onWheel, { passive: false });
		this.cleanupFns.push(() => scrollArea.removeEventListener("wheel", onWheel));

		// Mobile/Touch 2-finger Pinch-to-Zoom with live visual scale + crisp re-render on release
		let pinchStartDist = 0;
		let pinchStartZoom = 1.0;
		let pinchPreviewScale = 1.0;

		const getTouchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

		const onTouchStart = (e) => {
			if (e.touches.length === 2) {
				pinchStartDist = getTouchDist(e.touches[0], e.touches[1]);
				pinchStartZoom = this.zoom;
				pinchPreviewScale = 1.0;
			}
		};

		const onTouchMove = (e) => {
			if (e.touches.length === 2 && pinchStartDist > 0) {
				e.preventDefault();
				const curDist = getTouchDist(e.touches[0], e.touches[1]);
				const ratio = curDist / pinchStartDist;
				const targetZoom = Math.max(0.5, Math.min(3.0, pinchStartZoom * ratio));
				pinchPreviewScale = targetZoom / this.zoom;
				pagesWrap.style.transformOrigin = "top center";
				pagesWrap.style.transform = `scale(${pinchPreviewScale})`;
				if (zoomLabel) zoomLabel.textContent = `${Math.round(targetZoom * 100)}%`;
			}
		};

		const onTouchEnd = (e) => {
			if (pinchStartDist > 0 && e.touches.length < 2) {
				const finalZoom = this.zoom * pinchPreviewScale;
				pinchStartDist = 0;
				pinchPreviewScale = 1.0;
				pagesWrap.style.transform = "";
				pagesWrap.style.transformOrigin = "";
				applyZoom(finalZoom);
			}
		};

		pagesWrap.addEventListener("touchstart", onTouchStart, { passive: true });
		pagesWrap.addEventListener("touchmove", onTouchMove, { passive: false });
		pagesWrap.addEventListener("touchend", onTouchEnd, { passive: true });
		pagesWrap.addEventListener("touchcancel", onTouchEnd, { passive: true });
		this.cleanupFns.push(() => {
			pagesWrap.removeEventListener("touchstart", onTouchStart);
			pagesWrap.removeEventListener("touchmove", onTouchMove);
			pagesWrap.removeEventListener("touchend", onTouchEnd);
			pagesWrap.removeEventListener("touchcancel", onTouchEnd);
		});

		onProgress?.(100, "Ready");
		buildLazyPages();
	}
}
