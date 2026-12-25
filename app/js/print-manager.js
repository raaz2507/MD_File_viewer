import { A4Paginator } from "./print/a4-paginator.js";
import { PrintSettingsManager } from "./print/print-settings.js";

/**
 * Facade coordinating Visual A4 Sheet pagination, Print Control Panel, and PDF/Print export (SRP).
 */
export class PrintLayoutManager {
	constructor(storageManager, diagramEngine = null) {
		this.storageManager = storageManager;
		this.diagramEngine = diagramEngine;
		this.isA4View = false;
		this.elements = {};
		this.paginator = new A4Paginator();
		this.settings = new PrintSettingsManager(storageManager);
	}

	init(elements) {
		this.elements = elements;
		this.paginator.setElements(elements);
		this.settings.setElements(elements);
		this.bindEvents();
		this.restorePrintPrefs();
	}

	bindEvents() {
		this.elements.viewModeSlider?.querySelectorAll(".view-mode-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				const wantA4 = btn.dataset.mode === "a4";
				if (wantA4 !== this.isA4View) {
					void this.toggleA4View();
				}
			});
		});
		this.elements.btnPrintExecute?.addEventListener("click", () => this.executePrint());
		window.addEventListener("beforeprint", () => this.prepareForPrint());

		const onPrintSettingChange = () => this.applyPrintSettings();
		this.elements.printOrientation?.addEventListener("change", onPrintSettingChange);
		this.elements.printMargin?.addEventListener("change", () => {
			const isCustom = this.elements.printMargin.value === "custom";
			if (this.elements.printMarginCustom) this.elements.printMarginCustom.hidden = !isCustom;
			this.applyPrintSettings();
		});
		this.elements.printMarginCustom?.addEventListener("input", onPrintSettingChange);
		this.elements.printColorMode?.addEventListener("change", onPrintSettingChange);
		this.elements.printPageNumbers?.addEventListener("change", onPrintSettingChange);

		let resizeRaf = null;
		window.addEventListener("resize", () => {
			if (!this.isA4View) return;
			if (resizeRaf) cancelAnimationFrame(resizeRaf);
			resizeRaf = requestAnimationFrame(() => {
				resizeRaf = null;
				this.paginator.fitPagesToViewport(this.isA4View);
			});
		});

		const preserveScroll = (fn) => {
			const scrollArea = this.elements.docScrollArea || document.getElementById("doc-scroll-area");
			const prevScroll = scrollArea ? scrollArea.scrollTop : 0;
			fn();
			if (scrollArea && prevScroll > 0) {
				scrollArea.scrollTop = prevScroll;
			}
		};

		let typographyTimer = null;
		document.addEventListener("mdviewer:typography-changed", () => {
			if (!this.isA4View) return;
			const docContainer = this.elements.docContainer;
			if (!docContainer || docContainer.querySelector(".loading-spinner")) return;
			clearTimeout(typographyTimer);
			typographyTimer = setTimeout(() => {
				preserveScroll(() => {
					this.paginator.applyPagination();
					if (this.diagramEngine) {
						this.diagramEngine.fitAll(docContainer);
					}
				});
				document.dispatchEvent(new CustomEvent("mdviewer:diagram-status-refresh"));
			}, 120);
		});

		let repaginateTimer = null;
		document.addEventListener("mdviewer:a4-repaginate", () => {
			if (!this.isA4View) return;
			const docContainer = this.elements.docContainer;
			if (!docContainer || docContainer.querySelector(".loading-spinner")) return;
			clearTimeout(repaginateTimer);
			repaginateTimer = setTimeout(() => {
				if (!this.isA4View) return;
				preserveScroll(() => {
					this.paginator.applyPagination();
					if (this.diagramEngine) {
						this.diagramEngine.fitAll(docContainer);
					}
				});
				document.dispatchEvent(new CustomEvent("mdviewer:diagram-status-refresh"));
			}, 80);
		});
	}

	async toggleA4View(skipSave = false) {
		this.isA4View = !this.isA4View;
		const { docContainer } = this.elements;
		this.paginator.updateViewModeSlider(this.isA4View);

		if (this.isA4View) {
			if (this.diagramEngine && docContainer) {
				await this.diagramEngine.renderAllPending(docContainer);
			}
			docContainer?.querySelectorAll(".diagram-wrapper").forEach((w) => {
				const m = w.querySelector(".mermaid");
				const s = w.querySelector("svg");
				if (m) {
					m.style.width = "";
					m.style.height = "";
				}
				if (s) s.style.transform = "";
			});
			this.paginator.applyPagination();
			if (this.diagramEngine && docContainer) {
				this.diagramEngine.fitAll(docContainer);
			}
		} else {
			this.paginator.removePagination();
			if (this.diagramEngine && docContainer) {
				docContainer.querySelectorAll(".diagram-wrapper svg").forEach((s) => {
					s.style.removeProperty("max-height");
					s.style.removeProperty("width");
					s.style.removeProperty("height");
				});
				this.diagramEngine.fitAll(docContainer);
			}
		}
		if (!skipSave) this.settings.savePrefs(this.isA4View);
		document.dispatchEvent(new CustomEvent("mdviewer:diagram-status-refresh"));
	}

	applyA4Pagination() {
		this.paginator.applyPagination();
	}

	togglePrintPanel(forceState) {
		const { printPanel } = this.elements;
		if (!printPanel) return;

		const shouldShow = typeof forceState === "boolean" ? forceState : printPanel.hidden;
		printPanel.hidden = !shouldShow;

		if (shouldShow) {
			if (!this.isA4View) {
				void this.toggleA4View();
			}
			this.applyPrintSettings();
		}
	}

	applyPrintSettings(skipSave = false) {
		this.settings.applySettings(this.isA4View, () => this.paginator.applyPagination(), skipSave);
		document.dispatchEvent(new CustomEvent("mdviewer:diagram-status-refresh"));
	}

	enhanceDiagramsForPrint(container) {
		this.settings.enhanceDiagrams(container, () => this.isA4View, () => this.paginator.applyPagination());
	}

	restorePrintPrefs() {
		const prefs = this.settings.restorePrefs();
		if (prefs.isA4View && !this.isA4View) {
			void this.toggleA4View(true);
		} else {
			this.applyPrintSettings(true);
		}
	}

	prepareForPrint() {
		const docContainer = this.elements.docContainer;
		if (!docContainer) return;
		if (this.isA4View && this.diagramEngine) {
			this.diagramEngine.fitAll(docContainer);
		}
		if (docContainer.dataset.printFontLocked !== "true") {
			const prevInlineFontSize = docContainer.style.fontSize;
			const computedFontSize = getComputedStyle(docContainer).fontSize;
			if (computedFontSize) {
				docContainer.dataset.printFontLocked = "true";
				docContainer.style.fontSize = computedFontSize;
				window.addEventListener("afterprint", () => {
					docContainer.style.fontSize = prevInlineFontSize;
					delete docContainer.dataset.printFontLocked;
				}, { once: true });
			}
		}
	}

	async executePrint() {
		const docContainer = this.elements.docContainer;
		if (this.diagramEngine && docContainer) {
			await this.diagramEngine.renderAllPending(docContainer);
		}
		if (!this.isA4View) {
			await this.toggleA4View(true);
		}
		this.applyPrintSettings();
		this.prepareForPrint();
		window.print();
	}
}
