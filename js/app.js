/**
 * Main Application Orchestrator for Universal MD Reader (OOP + SRP).
 */
class MarkdownViewerApp {
	constructor(config) {
		this.config = config;
		this.currentMarkdown = "";
		this.storageManager = new window.DocumentStorageManager(config);
		this.markdownEnhancer = new window.MarkdownEnhancer();
		this.diagramEngine = new window.DiagramEngine(config.diagram);
		this.printManager = new window.PrintLayoutManager(this.storageManager, this.diagramEngine);
		this.themeManager = new window.ThemePreferenceManager(config, (mermaidTheme) => {
			if (this.currentMarkdown && this.elements?.docContainer) {
				void this.diagramEngine.rerenderForTheme(this.elements.docContainer, mermaidTheme);
			} else {
				this.diagramEngine.configureMermaid(mermaidTheme);
			}
		});
		this.fileManager = new window.FileNavigationManager(config, (fileName, content, fileIndex = 0) => {
			this.elements.currentFileIcon.textContent = "📄";
			this.elements.currentFileTitle.textContent = fileName;
			this.storageManager.saveLastDocument(fileName, content, fileIndex);
			this.openPanel(null);
			if (this.elements.docScrollArea) this.elements.docScrollArea.scrollTop = 0;
			void this.renderMarkdown(content);
		});
	}

	start() {
		this.elements = {
			sidebar: document.getElementById("sidebar"),
			outlinePanel: document.getElementById("outline-panel"),
			controlsPanel: document.getElementById("controls-panel"),
			statusPanel: document.getElementById("diagram-status-panel"),
			printPanel: document.getElementById("print-control-panel"),
			panelBackdrop: document.getElementById("panel-backdrop"),
			btnCollapseSidebar: document.getElementById("btn-collapse-sidebar"),
			btnExpandSidebar: document.getElementById("btn-expand-sidebar"),
			btnCollapseOutline: document.getElementById("btn-collapse-outline"),
			btnToggleOutline: document.getElementById("btn-toggle-outline"),
			btnToggleControls: document.getElementById("btn-toggle-controls"),
			btnCollapseControls: document.getElementById("btn-collapse-controls"),
			btnToggleStatus: document.getElementById("btn-toggle-status"),
			btnCollapseStatus: document.getElementById("btn-collapse-status"),
			btnTogglePrint: document.getElementById("btn-toggle-print"),
			btnOpenExternal: document.getElementById("btn-open-external-file"),
			universalFileInput: document.getElementById("universal-file-input"),
			btnOpenFolder: document.getElementById("btn-open-external-folder"),
			universalFolderInput: document.getElementById("universal-folder-input"),
			navList: document.getElementById("nav-list"),
			tocList: document.getElementById("toc-list"),
			currentFileTitle: document.getElementById("current-file-title"),
			currentFileIcon: document.getElementById("current-file-icon"),
			docScrollArea: document.getElementById("doc-scroll-area"),
			docContainer: document.getElementById("doc-container"),
			scrollProgressFill: document.getElementById("scroll-progress-fill"),
			btnScrollTop: document.getElementById("btn-scroll-top"),
			scrollTopPct: document.getElementById("scroll-top-pct"),
			btnReload: document.getElementById("btn-reload"),
			btnClearDoc: document.getElementById("btn-clear-doc"),
			btnExportDocLayout: document.getElementById("btn-export-doc-layout"),
			btnImportDocLayout: document.getElementById("btn-import-doc-layout"),
			layoutModeSlider: document.getElementById("layout-mode-slider"),
			inputImportDocLayout: document.getElementById("input-import-doc-layout"),
			btnFitAll: document.getElementById("btn-fit-all"),
			diagramStyleGroup: document.getElementById("diagram-style-group"),
			viewModeSlider: document.getElementById("view-mode-slider"),
			btnPrint: document.getElementById("btn-print"),
			printPanel: document.getElementById("print-control-panel"),
			printOrientation: document.getElementById("print-orientation"),
			printMargin: document.getElementById("print-margin"),
			printMarginCustom: document.getElementById("print-margin-custom"),
			printColorMode: document.getElementById("print-color-mode"),
			printPageNumbers: document.getElementById("print-page-numbers"),
			btnPrintExecute: document.getElementById("btn-print-execute"),
			btnPrintClose: document.getElementById("btn-print-close"),
			themeSlider: document.getElementById("theme-slider"),
			btnColorMode: document.getElementById("btn-color-mode"),
			selectCodeTheme: document.getElementById("select-code-theme"),
			selectCodeBg: document.getElementById("select-code-bg"),
			selectFontFamily: document.getElementById("select-font-family"),
			textAlignGroup: document.getElementById("text-align-group"),
			fontSizePopoverWrap: document.getElementById("font-size-popover-wrap"),
			btnFontSizeToggle: document.getElementById("btn-font-size-toggle"),
			fontSizeDropdown: document.getElementById("font-size-dropdown"),
			fontSizeSlider: document.getElementById("font-size-slider"),
			btnFontReset: document.getElementById("btn-font-reset"),
			fontSizeLabel: document.getElementById("font-size-label")
		};

		this.themeManager.init(this.elements);
		const savedStyle = this.loadDiagramStyle();
		this.diagramEngine.configureMermaid(this.themeManager.getMermaidTheme(), savedStyle);
		this.updateDiagramStyleButtons(savedStyle);
		this.diagramEngine.initLayoutModeSlider(this.elements.layoutModeSlider, this.elements.docContainer);
		this.fileManager.init(this.elements);
		this.printManager.init(this.elements);
		this.diagramStatusPanel = new window.DiagramStatusPanel(
			this.elements.statusPanel,
			() => this.openPanel(null)
		);
		this.mobileDock = new window.MobileNotchDock(document.querySelector(".mobile-bottom-dock"));
		let statusRaf = null;
		const scheduleStatusRefresh = () => {
			if (statusRaf) cancelAnimationFrame(statusRaf);
			statusRaf = requestAnimationFrame(() => {
				statusRaf = null;
				this.diagramStatusPanel?.analyze(this.elements.docContainer, this.printManager.isA4View);
			});
		};
		document.addEventListener("mdviewer:diagram-status-refresh", scheduleStatusRefresh);
		this.bindGlobalActions();
		if (window.innerWidth > 768) {
			this.openPanel("controls");
		} else {
			this.mobileDock?.sync(true);
		}
		void this.restoreLastDocument();
	}

	async restoreLastDocument() {
		try {
			const { parsedFiles, savedIdx, savedContent, savedTitle, savedScroll } = this.storageManager.loadLastDocument();

			if (parsedFiles) {
				const safeIdx = Math.max(0, Math.min(parsedFiles.length - 1, savedIdx));
				this.fileManager.restoreEntries(parsedFiles, `Restored (${parsedFiles.length})`, safeIdx);
			} else if (savedContent) {
				this.fileManager.restoreEntries(
					[{ name: savedTitle || "Restored Document", fileName: savedTitle || "Restored Document", content: savedContent }],
					"Restored (1)",
					0
				);
			}

			if (savedContent) {
				this.elements.currentFileIcon.textContent = "📄";
				this.elements.currentFileTitle.textContent = savedTitle || "Restored Document";
				await this.renderMarkdown(savedContent);
				if (this.elements.docScrollArea && savedScroll > 0) {
					setTimeout(() => {
						this.elements.docScrollArea.scrollTop = savedScroll;
						this.updateScrollUI();
					}, 100);
				}
				return;
			}
		} catch {
			// Ignore storage read errors and show welcome screen.
		}
		this.renderWelcome();
	}

	clearSavedDocument() {
		this.storageManager.clearSavedDocument();
		this.currentMarkdown = "";
		this.fileManager.clearFiles();
		if (this.elements.docScrollArea) this.elements.docScrollArea.scrollTop = 0;
		this.renderWelcome();
		this.updateScrollUI();
	}

	updateScrollUI() {
		const { docScrollArea, scrollProgressFill, btnScrollTop, scrollTopPct } = this.elements;
		if (!docScrollArea) return;
		const { scrollTop, scrollHeight, clientHeight } = docScrollArea;
		const maxScroll = scrollHeight - clientHeight;
		const pct = maxScroll > 0 ? Math.min(100, Math.max(0, (scrollTop / maxScroll) * 100)) : 0;
		const roundedPct = Math.round(pct);
		if (scrollProgressFill) scrollProgressFill.style.transform = `scaleX(${pct / 100})`;
		if (btnScrollTop) {
			btnScrollTop.style.setProperty("--scroll-pct", `${pct}%`);
			btnScrollTop.classList.toggle("visible", scrollTop > 200);
		}
		if (scrollTopPct) scrollTopPct.textContent = `${roundedPct}%`;
	}

	openPanel(panelName) {
		const {
			sidebar,
			outlinePanel,
			controlsPanel,
			statusPanel,
			printPanel,
			panelBackdrop,
			btnExpandSidebar,
			btnToggleOutline,
			btnToggleControls,
			btnToggleStatus,
			btnTogglePrint
		} = this.elements;
		const showFiles = panelName === "files";
		const showOutline = panelName === "outline";
		const showControls = panelName === "controls";
		const showStatus = panelName === "status";
		const showPrint = panelName === "print";
		const showBackdrop = showFiles || showOutline || showStatus || showPrint;

		sidebar?.classList.toggle("open", showFiles);
		sidebar?.setAttribute("aria-hidden", String(!showFiles));
		outlinePanel?.classList.toggle("open", showOutline);
		outlinePanel?.setAttribute("aria-hidden", String(!showOutline));
		controlsPanel?.classList.toggle("open", showControls);
		controlsPanel?.setAttribute("aria-hidden", String(!showControls));
		statusPanel?.classList.toggle("open", showStatus);
		statusPanel?.setAttribute("aria-hidden", String(!showStatus));
		printPanel?.classList.toggle("open", showPrint);
		printPanel?.setAttribute("aria-hidden", String(!showPrint));

		btnExpandSidebar?.classList.toggle("active", showFiles);
		btnToggleOutline?.classList.toggle("active", showOutline);
		btnToggleControls?.classList.toggle("active", showControls);
		btnToggleStatus?.classList.toggle("active", showStatus);
		btnTogglePrint?.classList.toggle("active", showPrint);
		panelBackdrop?.classList.toggle("open", showBackdrop);
		this.mobileDock?.sync();
	}

	bindGlobalActions() {
		const togglePanel = (name) => {
			const map = {
				files: this.elements.sidebar,
				outline: this.elements.outlinePanel,
				controls: this.elements.controlsPanel,
				status: this.elements.statusPanel,
				print: this.elements.printPanel
			};
			const target = map[name];
			const isOpen = target?.classList.contains("open");
			this.openPanel(isOpen ? null : name);
		};
		this.elements.btnCollapseSidebar?.addEventListener("click", () => this.openPanel(null));
		this.elements.btnCollapseOutline?.addEventListener("click", () => this.openPanel(null));
		this.elements.btnCollapseControls?.addEventListener("click", () => this.openPanel(null));
		this.elements.btnCollapseStatus?.addEventListener("click", () => this.openPanel(null));
		this.elements.btnPrintClose?.addEventListener("click", () => this.openPanel(null));
		this.elements.btnExpandSidebar?.addEventListener("click", () => togglePanel("files"));
		this.elements.btnToggleOutline?.addEventListener("click", () => togglePanel("outline"));
		this.elements.btnToggleControls?.addEventListener("click", () => togglePanel("controls"));
		this.elements.btnToggleStatus?.addEventListener("click", async () => {
			if (this.elements.docContainer) {
				await this.diagramEngine.renderAllPending(this.elements.docContainer);
			}
			this.diagramStatusPanel?.analyze(this.elements.docContainer, this.printManager.isA4View);
			togglePanel("status");
		});
		this.elements.btnTogglePrint?.addEventListener("click", async () => {
			const isOpen = this.elements.printPanel?.classList.contains("open");
			if (!isOpen) {
				if (!this.printManager.isA4View) {
					await this.printManager.toggleA4View();
				}
				this.printManager.applyPrintSettings();
			}
			togglePanel("print");
		});
		this.elements.panelBackdrop?.addEventListener("click", () => this.openPanel(null));
		document.addEventListener("keydown", (e) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
				e.preventDefault();
				togglePanel("files");
			} else if (e.key === "Escape") {
				this.openPanel(null);
			}
		});

		this.elements.btnFitAll?.addEventListener("click", () => this.diagramEngine.fitAll(this.elements.docContainer));
		this.elements.diagramStyleGroup?.querySelectorAll(".style-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				const nextStyle = btn.dataset.style || "auto";
				this.saveDiagramStyle(nextStyle);
				this.updateDiagramStyleButtons(nextStyle);
				const appMermaidTheme = this.themeManager.getMermaidTheme();
				this.diagramEngine.diagramStyle = nextStyle;
				if (this.currentMarkdown && this.elements?.docContainer) {
					void this.diagramEngine.rerenderForTheme(this.elements.docContainer, appMermaidTheme);
				} else {
					this.diagramEngine.configureMermaid(appMermaidTheme, nextStyle);
				}
			});
		});
		this.elements.btnReload?.addEventListener("click", async () => {
			if (this.currentMarkdown) {
				await this.renderMarkdown(this.currentMarkdown, { forceRenderDiagrams: true });
			} else {
				this.renderWelcome();
			}
		});

		let resizeFitTimer = null;
		window.addEventListener("resize", () => {
			clearTimeout(resizeFitTimer);
			resizeFitTimer = setTimeout(() => {
				if (this.elements.docContainer && !this.printManager.isA4View) {
					this.diagramEngine.fitAll(this.elements.docContainer);
				}
			}, 150);
		});
		this.elements.btnClearDoc?.addEventListener("click", () => this.clearSavedDocument());
		this.elements.btnExportDocLayout?.addEventListener("click", () => this.diagramEngine.exportDocumentLayouts(this.elements.currentFileTitle?.textContent));
		this.elements.btnImportDocLayout?.addEventListener("click", () => this.elements.inputImportDocLayout?.click());
		this.elements.inputImportDocLayout?.addEventListener("change", async (e) => {
			const file = e.target.files?.[0];
			if (!file) return;
			await this.diagramEngine.importDocumentLayouts(file, this.elements.docContainer);
			e.target.value = "";
		});
		this.elements.btnScrollTop?.addEventListener("click", () => {
			this.elements.docScrollArea?.scrollTo({ top: 0, behavior: "smooth" });
		});

		let scrollTimer = null;
		let scrollRaf = null;
		this.elements.docScrollArea?.addEventListener("scroll", () => {
			if (!scrollRaf) {
				scrollRaf = requestAnimationFrame(() => {
					scrollRaf = null;
					this.updateScrollUI();
				});
			}
			if (!this.currentMarkdown) return;
			clearTimeout(scrollTimer);
			scrollTimer = setTimeout(() => {
				this.storageManager.saveScrollTop(this.elements.docScrollArea.scrollTop);
			}, 150);
		}, { passive: true });
	}

	async renderMarkdown(markdownText, { forceRenderDiagrams = false } = {}) {
		this.currentMarkdown = markdownText;
		const { docContainer, docScrollArea, tocList } = this.elements;
		const prevScrollTop = docScrollArea ? docScrollArea.scrollTop : 0;
		try {
			docContainer.innerHTML = marked.parse(markdownText);
			if (typeof renderMathInElement === "function" && typeof katex !== "undefined") {
				renderMathInElement(docContainer, {
					delimiters: this.config.katexDelimiters,
					throwOnError: false
				});
			}
			const useLazy = !this.printManager.isA4View && !forceRenderDiagrams;
			await this.diagramEngine.renderInContainer(docContainer, { lazy: useLazy });
			this.printManager.enhanceDiagramsForPrint(docContainer);
			this.markdownEnhancer.enhanceAll(docContainer, tocList, () => this.openPanel(null));
			if (this.printManager.isA4View) {
				docContainer.querySelectorAll(".diagram-wrapper").forEach((w) => {
					const m = w.querySelector(".mermaid");
					const s = w.querySelector("svg");
					if (m) {
						m.style.width = "";
						m.style.height = "";
					}
					if (s) s.style.transform = "";
				});
				this.printManager.applyA4Pagination();
				this.diagramEngine.fitAll(docContainer);
				this.printManager.applyA4Pagination();
			}
			this.themeManager.syncCodeMixedState();
			if (docScrollArea && prevScrollTop > 0) {
				docScrollArea.scrollTop = prevScrollTop;
			}
			this.updateScrollUI();
			this.diagramStatusPanel?.analyze(docContainer, this.printManager.isA4View);
		} catch (err) {
			docContainer.innerHTML = `<div class="error-banner">Error parsing markdown: ${err.message}</div>`;
		}
	}

	loadDiagramStyle() {
		const saved = window.MDVStorageUtils.getItem("mdv_mermaid_style");
		if (saved) return saved;
		return window.MDVStorageUtils.getItem("mdv_mermaid_look") === "handDrawn" ? "sketch" : "auto";
	}

	saveDiagramStyle(style) {
		window.MDVStorageUtils.setItem("mdv_mermaid_style", style);
	}

	updateDiagramStyleButtons(style) {
		document.documentElement.setAttribute("data-mermaid-style", style);
		this.elements.diagramStyleGroup?.querySelectorAll(".style-btn").forEach((btn) => {
			const isActive = btn.dataset.style === style;
			btn.classList.toggle("active", isActive);
			btn.setAttribute("aria-pressed", String(isActive));
		});
	}

	renderWelcome() {
		if (this.elements.tocList) {
			this.elements.tocList.innerHTML = `<div class="nav-empty-hint">Open a Markdown document to view its Table of Contents.</div>`;
		}
		this.elements.currentFileTitle.textContent = "Welcome";
		this.elements.docContainer.innerHTML = `
			<div class="welcome-card">
				<h2>📂 ${this.config.appName}</h2>
				<p>Select any <b>.md</b> file or folder (like <code>sinopsis/</code>), or drag &amp; drop files anywhere on this window.</p>
				<button id="btn-welcome-open" class="btn-primary">📁 Open Markdown File(s)</button>
			</div>
		`;
		document.getElementById("btn-welcome-open")?.addEventListener("click", () => {
			this.elements.universalFileInput?.click();
		});
	}
}

document.addEventListener("DOMContentLoaded", () => {
	const app = new MarkdownViewerApp(window.MDViewerConfig);
	app.start();
});
