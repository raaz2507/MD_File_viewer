import { marked } from "marked";
import { markedEmoji } from "marked-emoji";
import { MDViewerConfig } from "./config.js";

let katexAutoRenderPromise = null;
let emojiRegistered = false;
let emojiLoadPromise = null;

async function ensureEmojiSupport(markdownText) {
	if (emojiRegistered || typeof markdownText !== "string" || !/:[a-z0-9_+-]+:/i.test(markdownText)) return;
	if (!emojiLoadPromise) {
		emojiLoadPromise = import("virtual:gemoji-map").then((mod) => {
			const gemojiMap = mod.default || mod;
			if (!emojiRegistered) {
				marked.use(markedEmoji({
					emojis: gemojiMap,
					renderer: (token) => token.emoji
				}));
				emojiRegistered = true;
			}
		});
	}
	await emojiLoadPromise;
}

async function loadKatexAutoRender() {
	if (!katexAutoRenderPromise) {
		katexAutoRenderPromise = Promise.all([
			import("katex/dist/katex.min.css"),
			import("katex/dist/contrib/mhchem.mjs"),
			import("katex/dist/contrib/copy-tex.mjs"),
			import("katex/dist/contrib/auto-render.mjs")
		]).then(([, , , autoRenderMod]) => autoRenderMod.default || autoRenderMod);
	}
	return katexAutoRenderPromise;
}

function hasMathSyntax(container) {
	const text = container?.textContent || "";
	return text.includes("$$") || /\$[^\s$][^$]*\$|\\ce\{|\\pu\{/.test(text);
}

function collectAstStats(markdownText) {
	const tokens = marked.lexer(markdownText || "");
	let words = 0;
	let headings = 0;
	let codeBlocks = 0;
	let links = 0;

	const walk = (list) => {
		if (!Array.isArray(list)) return;
		for (const token of list) {
			if (!token) continue;
			if (token.type === "code") {
				codeBlocks += 1;
				continue;
			}
			if (token.type === "html" || token.type === "space" || token.type === "hr") continue;
			if (token.type === "heading") headings += 1;
			if (token.type === "link") links += 1;
			if (Array.isArray(token.tokens) && token.tokens.length > 0) {
				walk(token.tokens);
			} else if (token.type === "text" || token.type === "codespan" || token.type === "strong" || token.type === "em") {
				words += (token.text || "").split(/\s+/).filter(Boolean).length;
			}
			if (token.type === "list" && Array.isArray(token.items)) {
				token.items.forEach((item) => walk(item.tokens));
			}
			if (token.type === "table") {
				(token.header || []).forEach((cell) => walk(cell.tokens));
				(token.rows || []).forEach((row) => row.forEach((cell) => walk(cell.tokens)));
			}
		}
	};

	walk(tokens);
	return { words, headings, codeBlocks, links };
}
import { MDVStorageUtils } from "./core/storage-utils.js";
import { MDVDomUtils } from "./core/dom-utils.js";
import { FormatGatingController } from "./core/format-gating.js";
import { I18n } from "./core/i18n.js";
import { LoadingStatusCard } from "./core/loading-status.js";
import { MediaResizer } from "./core/media-resizer.js";
import { DocumentStorageManager } from "./storage-manager.js";
import { MarkdownEnhancer } from "./markdown-enhancer.js";
import { CodeDocumentEnhancer } from "./markdown/code-enhancements.js";
import { DocSearchController } from "./markdown/doc-search.js";
import { LiveMarkdownEditor } from "./markdown/live-editor.js";
import { MarkdownPreprocessor } from "./markdown/markdown-preprocessor.js";
import { DocumentFormatter } from "./markdown/document-formatter.js";
import { PdfViewerController } from "./markdown/pdf-viewer.js";
import { HtmlSanitizer } from "./markdown/html-sanitizer.js";
import { TaskListEditor } from "./markdown/task-list-editor.js";
import { MarkdownTocBuilder } from "./markdown/toc-builder.js";
import { DiagramEngine } from "./diagram-engine.js";
import { PrintLayoutManager } from "./print-manager.js";
import { ThemePreferenceManager } from "./theme-manager.js";
import { DiagramSettingsController } from "./diagram/diagram-settings-controller.js";
import { DiagramStatusPanel } from "./diagram/diagram-status-panel.js";
import { FileNavigationManager } from "./file-manager.js";
import { MobileNotchDock } from "./ui/mobile-dock.js";
import { PanelManager } from "./ui/panel-manager.js";
import { CustomSelectEnhancer } from "./ui/custom-select.js";
import { AndroidGalleryController } from "./ui/android-gallery.js";

/**
 * Main Application Orchestrator for Universal MD Reader (OOP + SRP + Loosely Coupled).
 */
export class MarkdownViewerApp {
	constructor(config = MDViewerConfig) {
		this.config = config;
		this.currentMarkdown = "";
		this.hasUnsavedChanges = false;
		this.storageManager = new DocumentStorageManager(config);
		this.markdownEnhancer = new MarkdownEnhancer(config.diagram);
		this.pdfViewer = new PdfViewerController();
		this.docSearch = new DocSearchController();
		this.liveEditor = new LiveMarkdownEditor({
			onContentChange: (newText) => this.handleEditorChange(newText),
			onNewDocument: () => this.createNewDocument()
		});
		this.diagramEngine = new DiagramEngine(config.diagram);
		this.printManager = new PrintLayoutManager(this.storageManager, this.diagramEngine);
		this.themeManager = new ThemePreferenceManager(config, (mermaidTheme) => {
			if (this.currentMarkdown && this.elements?.docContainer) {
				void this.diagramEngine.rerenderForTheme(this.elements.docContainer, mermaidTheme);
			} else {
				this.diagramEngine.configureMermaid(mermaidTheme);
			}
		});
		this.diagramSettings = new DiagramSettingsController(this.diagramEngine, this.themeManager);
		this.fileManager = new FileNavigationManager(config, (fileName, content, fileIndex = 0) => {
			if (content instanceof Uint8Array || fileName.toLowerCase().endsWith(".pdf")) {
				this.panelManager?.open(null);
				void this.renderPdf(fileName, content);
				return;
			}
			this.setDocType("markdown");
			this.elements.currentFileIcon.className = "mdv-icon mdv-icon--file-text";
			this.elements.currentFileIcon.textContent = "";
			this.elements.currentFileTitle.textContent = fileName;
			this.setUnsavedChanges(false);
			this.storageManager.saveLastDocument(fileName, content, fileIndex);
			this.panelManager?.open(null);
			if (this.elements.docScrollArea) this.elements.docScrollArea.scrollTop = 0;
			void this.renderMarkdown(content);
		});
	}

	start() {
		this.elements = this.collectElements();
		I18n.init(document.getElementById("lang-popover-wrap"));
		this.themeManager.init(this.elements);
		this.diagramSettings.init(this.elements, () => ({
			hasDocument: Boolean(this.currentMarkdown),
			docContainer: this.elements?.docContainer
		}));
		this.diagramEngine.initLayoutModeSlider(this.elements.layoutModeSlider, this.elements.docContainer);
		this.fileManager.init(this.elements);
		this.printManager.init(this.elements);
		this.docSearch.init(this.elements, () => this.elements.docContainer);
		this.liveEditor.init(this.elements);

		this.mobileDock = new MobileNotchDock(document.querySelector(".mobile-bottom-dock"));
		this.panelManager = new PanelManager(this.elements, this.mobileDock);
		this.diagramStatusPanel = new DiagramStatusPanel(
			this.elements.statusPanel,
			() => this.panelManager.open(null)
		);

		this.bindGlobalActions();
		CustomSelectEnhancer.enhanceAll();
		this.androidGallery = new AndroidGalleryController();
		this.androidGallery.init(document.getElementById("btn-open-android-gallery"));
		FormatGatingController.bindDisabledClickToast();
		if (window.innerWidth > 768) {
			this.panelManager.open("controls");
		} else {
			this.mobileDock?.sync(true);
		}
		if ("launchQueue" in window && typeof window.launchQueue.setConsumer === "function") {
			window.launchQueue.setConsumer(async (launchParams) => {
				const handle = launchParams?.files?.[0];
				if (!handle) return;
				const file = await handle.getFile();
				const content = await file.text();
				this.openExternalContent(file.name, content);
			});
		}

		window.addEventListener("mdviewer:open-external-file", (e) => {
			const { name, content, isBase64 } = e.detail || {};
			if (typeof content === "string") {
				this.openExternalContent(name || "document.md", content, Boolean(isBase64));
			}
		});

		const pendingRaw = window.AndroidFileBridge?.consumePendingFile?.();
		let openedFromAndroid = false;
		if (pendingRaw) {
			try {
				const parsed = JSON.parse(pendingRaw);
				if (typeof parsed?.content === "string") {
					this.openExternalContent(parsed.name || "document.md", parsed.content, Boolean(parsed.isBase64));
					openedFromAndroid = true;
				}
			} catch {
				// Ignore malformed bridge payload.
			}
		}

		if (!openedFromAndroid) {
			void this.restoreLastDocument();
		}
	}

	setDocType(type) {
		document.documentElement.dataset.docType = type;
		if (type === "pdf") {
			this.liveEditor.setWorkspaceMode("view");
			if (this.elements?.btnSaveDoc) this.elements.btnSaveDoc.disabled = true;
			const openPanel = document.querySelector(".floating-panel.open");
			if (openPanel && ["editor-panel", "diagram-status-panel", "print-control-panel"].includes(openPanel.id)) {
				this.panelManager?.open(null);
			}
		}
		FormatGatingController.apply(type);
	}

	openExternalContent(fileName, content, isBase64 = false) {
		const name = fileName || "document.md";
		if (isBase64 || name.toLowerCase().endsWith(".pdf")) {
			void this.renderPdf(name, content);
			return;
		}
		this.setDocType("markdown");
		this.elements.currentFileIcon.className = "mdv-icon mdv-icon--file-text";
		this.elements.currentFileIcon.textContent = "";
		this.elements.currentFileTitle.textContent = name;
		this.setUnsavedChanges(false);
		this.storageManager.saveLastDocument(name, content, 0);
		if (this.elements.docScrollArea) this.elements.docScrollArea.scrollTop = 0;
		void this.renderMarkdown(content);
	}

	async renderPdf(fileName, bytesOrBase64) {
		this.setDocType("pdf");
		this.currentMarkdown = "";
		this.setUnsavedChanges(false);
		this.elements.currentFileIcon.className = "mdv-icon mdv-icon--file-pdf";
		this.elements.currentFileIcon.textContent = "";
		this.elements.currentFileTitle.textContent = fileName || "document.pdf";
		if (this.elements.docScrollArea) this.elements.docScrollArea.scrollTop = 0;

		const { docContainer, tocList, docStatsPill } = this.elements;
		LoadingStatusCard.show(docContainer, {
			title: `Opening ${fileName || "PDF"}...`,
			detail: "Preparing PDF data...",
			percent: 10
		});

		let bytes;
		if (bytesOrBase64 instanceof Uint8Array) {
			bytes = bytesOrBase64;
		} else if (typeof bytesOrBase64 === "string") {
			bytes = MDVDomUtils.base64ToUint8Array(bytesOrBase64);
		} else {
			LoadingStatusCard.showError(docContainer, {
				title: "Could Not Open PDF",
				detail: "Unsupported PDF data format."
			});
			return;
		}

		try {
			await this.pdfViewer.render(
				bytes,
				docContainer,
				tocList,
				({ pages }) => {
					if (docStatsPill) {
						docStatsPill.innerHTML = `<span class="mdv-icon mdv-icon--file-pdf" aria-hidden="true"></span><span>${pages} ${pages === 1 ? "page" : "pages"}</span><span>·</span><span>PDF View</span>`;
					}
				},
				(percent, detail) => {
					LoadingStatusCard.update(docContainer, { detail, percent });
				}
			);
		} catch (err) {
			LoadingStatusCard.showError(docContainer, {
				title: "Could Not Open PDF",
				detail: err?.message || "Invalid or unsupported PDF file."
			});
		}
	}

	collectElements() {
		const byId = (id) => document.getElementById(id);
		return {
			sidebar: byId("sidebar"),
			outlinePanel: byId("outline-panel"),
			controlsPanel: byId("controls-panel"),
			statusPanel: byId("diagram-status-panel"),
			printPanel: byId("print-control-panel"),
			dangerPanel: byId("danger-panel"),
			editorPanel: byId("editor-panel"),
			mainContent: byId("main-content"),
			workspaceModeSlider: byId("workspace-mode-slider"),
			panelBackdrop: byId("panel-backdrop"),
			btnCollapseSidebar: byId("btn-collapse-sidebar"),
			btnExpandSidebar: byId("btn-expand-sidebar"),
			btnCollapseOutline: byId("btn-collapse-outline"),
			btnToggleOutline: byId("btn-toggle-outline"),
			btnToggleEditor: byId("btn-toggle-editor"),
			btnCollapseEditor: byId("btn-collapse-editor"),
			btnEditorNew: byId("btn-editor-new"),
			btnEditorUndo: byId("btn-editor-undo"),
			btnEditorRedo: byId("btn-editor-redo"),
			editorFormatToolbar: byId("editor-format-toolbar"),
			editorInsertToolbar: byId("editor-insert-toolbar"),
			editorFindInput: byId("editor-find-input"),
			editorReplaceInput: byId("editor-replace-input"),
			btnEditorReplace: byId("btn-editor-replace"),
			btnEditorReplaceAll: byId("btn-editor-replace-all"),
			btnEditorSyncScroll: byId("btn-editor-sync-scroll"),
			btnEditorWrap: byId("btn-editor-wrap"),
			liveEditorTextarea: byId("live-editor-textarea"),
			quickSearchInput: byId("quick-search-input"),
			quickSearchCount: byId("quick-search-count"),
			btnSearchPrev: byId("btn-search-prev"),
			btnSearchNext: byId("btn-search-next"),
			btnSearchCase: byId("btn-search-case"),
			btnSearchClear: byId("btn-search-clear"),
			docStatsPill: byId("doc-stats-pill"),
			btnToggleControls: byId("btn-toggle-controls"),
			btnCollapseControls: byId("btn-collapse-controls"),
			btnToggleStatus: byId("btn-toggle-status"),
			btnCollapseStatus: byId("btn-collapse-status"),
			btnTogglePrint: byId("btn-toggle-print"),
			btnToggleDanger: byId("btn-toggle-danger"),
			btnDangerClose: byId("btn-danger-close"),
			dangerStorageSummary: byId("danger-storage-summary"),
			btnDangerClearDoc: byId("btn-danger-clear-doc"),
			btnDangerClearAllDocs: byId("btn-danger-clear-all-docs"),
			btnDangerResetPrefs: byId("btn-danger-reset-prefs"),
			btnDangerFactoryReset: byId("btn-danger-factory-reset"),
			btnOpenExternal: byId("btn-open-external-file"),
			universalFileInput: byId("universal-file-input"),
			btnOpenFolder: byId("btn-open-external-folder"),
			universalFolderInput: byId("universal-folder-input"),
			navList: byId("nav-list"),
			tocList: byId("toc-list"),
			currentFileTitle: byId("current-file-title"),
			currentFileIcon: byId("current-file-icon"),
			docScrollArea: byId("doc-scroll-area"),
			docContainer: byId("doc-container"),
			scrollProgressFill: byId("scroll-progress-fill"),
			btnScrollTop: byId("btn-scroll-top"),
			scrollTopPct: byId("scroll-top-pct"),
			btnSaveDoc: byId("btn-save-doc"),
			btnReload: byId("btn-reload"),
			btnClearDoc: byId("btn-clear-doc"),
			btnExportDocLayout: byId("btn-export-doc-layout"),
			btnImportDocLayout: byId("btn-import-doc-layout"),
			layoutModeSlider: byId("layout-mode-slider"),
			inputImportDocLayout: byId("input-import-doc-layout"),
			btnFitAll: byId("btn-fit-all"),
			btnMermaidUniformAll: byId("btn-mermaid-uniform-all"),
			diagramStyleGroup: byId("diagram-style-group"),
			selectMermaidCurve: byId("select-mermaid-curve"),
			selectMermaidDir: byId("select-mermaid-dir"),
			selectMermaidSpacing: byId("select-mermaid-spacing"),
			mermaidFontCombobox: byId("global-mermaid-font-combobox"),
			btnMermaidSeqNums: byId("btn-mermaid-seq-nums"),
			btnMermaidMirror: byId("btn-mermaid-mirror"),
			btnMermaidSyncFont: byId("btn-mermaid-sync-font"),
			btnMermaidHtmlLabels: byId("btn-mermaid-html-labels"),
			viewModeSlider: byId("view-mode-slider"),
			printOrientation: byId("print-orientation"),
			printMargin: byId("print-margin"),
			printMarginCustom: byId("print-margin-custom"),
			printColorMode: byId("print-color-mode"),
			printPageNumbers: byId("print-page-numbers"),
			btnPrintExecute: byId("btn-print-execute"),
			btnPrintClose: byId("btn-print-close"),
			themePopoverWrap: byId("theme-popover-wrap"),
			themeModeSlider: byId("theme-mode-slider"),
			colorModeSlider: byId("color-mode-slider"),
			selectCodeTheme: byId("select-code-theme"),
			selectCodeBg: byId("select-code-bg"),
			btnCodeLineNumbers: byId("btn-code-line-numbers"),
			btnCodeWrap: byId("btn-code-wrap"),
			inputLineNumStart: byId("input-line-num-start"),
			selectLineNumFormat: byId("select-line-num-format"),
			inputLineNumColor: byId("input-line-num-color"),
			btnResetLineNumColor: byId("btn-reset-line-num-color"),
			btnCodeZebra: byId("btn-code-zebra"),
			inputCodeZebraColor: byId("input-code-zebra-color"),
			btnResetCodeZebra: byId("btn-reset-code-zebra"),
			tabSizeSlider: byId("tab-size-slider"),
			btnSoftBreaks: byId("btn-soft-breaks"),
			selectFontFamily: byId("select-font-family"),
			textAlignGroup: byId("text-align-group"),
			fontSizePopoverWrap: byId("font-size-popover-wrap"),
			btnFontSizeToggle: byId("btn-font-size-toggle"),
			fontSizeDropdown: byId("font-size-dropdown"),
			fontSizeSlider: byId("font-size-slider"),
			btnFontReset: byId("btn-font-reset"),
			fontSizeLabel: byId("font-size-label")
		};
	}

	bindGlobalActions() {
		const topChrome = document.querySelector(".top-chrome");
		const btnMobileToggle = document.getElementById("btn-mobile-chrome-toggle");
		const setMobileChromeExpanded = (expanded, save = true) => {
			if (!topChrome) return;
			topChrome.classList.toggle("mobile-chrome-expanded", expanded);
			btnMobileToggle?.setAttribute("aria-expanded", String(expanded));
			if (save) MDVStorageUtils.setItem("mdv_mobile_chrome_expanded", expanded ? "true" : "false");
		};
		if (MDVStorageUtils.getItem("mdv_mobile_chrome_expanded") === "true") {
			setMobileChromeExpanded(true, false);
		}
		btnMobileToggle?.addEventListener("click", () => {
			const next = !topChrome?.classList.contains("mobile-chrome-expanded");
			setMobileChromeExpanded(next);
		});

		this.panelManager.bindEvents({
			onSave: () => void this.saveCurrentDocument(),
			onFind: () => {
				setMobileChromeExpanded(true);
				this.docSearch.focusInput();
			},
			onBeforeStatus: async () => {
				if (this.elements.docContainer) {
					await this.diagramEngine.renderAllPending(this.elements.docContainer);
				}
				this.diagramStatusPanel?.analyze(this.elements.docContainer, this.printManager.isA4View);
			},
			onBeforePrint: async () => {
				if (!this.printManager.isA4View) await this.printManager.toggleA4View();
				this.printManager.applyPrintSettings();
			},
			onBeforeDanger: () => this.refreshDangerSummary()
		});

		this.bindDangerZoneActions();

		let statusRaf = null;
		document.addEventListener("mdviewer:diagram-status-refresh", () => {
			if (statusRaf) cancelAnimationFrame(statusRaf);
			statusRaf = requestAnimationFrame(() => {
				statusRaf = null;
				this.diagramStatusPanel?.analyze(this.elements.docContainer, this.printManager.isA4View);
			});
		});

		document.addEventListener("mdviewer:marked-option-change", () => {
			if (this.currentMarkdown) {
				void this.renderMarkdown(this.currentMarkdown);
			}
		});

		this.elements.btnSaveDoc?.addEventListener("click", () => void this.saveCurrentDocument());
		this.elements.btnFitAll?.addEventListener("click", () => this.diagramEngine.fitAll(this.elements.docContainer));
		this.elements.btnClearDoc?.addEventListener("click", () => this.clearSavedDocument());
		this.elements.btnExportDocLayout?.addEventListener("click", () => this.diagramEngine.exportDocumentLayouts(this.elements.currentFileTitle?.textContent));
		this.elements.btnImportDocLayout?.addEventListener("click", () => this.elements.inputImportDocLayout?.click());
		this.elements.inputImportDocLayout?.addEventListener("change", async (e) => {
			const file = e.target.files?.[0];
			if (!file) return;
			await this.diagramEngine.importDocumentLayouts(file, this.elements.docContainer);
			e.target.value = "";
		});
		this.elements.btnReload?.addEventListener("click", async () => {
			if (this.currentMarkdown) {
				await this.renderMarkdown(this.currentMarkdown, { forceRenderDiagrams: true });
			} else {
				this.renderWelcome();
			}
		});
		this.elements.btnScrollTop?.addEventListener("click", () => {
			this.elements.docScrollArea?.scrollTo({ top: 0, behavior: "smooth" });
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

	async restoreLastDocument() {
		try {
			const urlParam = new URLSearchParams(window.location.search).get("url");
			if (urlParam && (await this.fileManager.openFromUrl(urlParam))) {
				return;
			}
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
		this.setUnsavedChanges(false);
		this.updateDocStats("");
		this.liveEditor.setValue("");
		this.docSearch.clearSearch();
		this.fileManager.clearFiles();
		if (this.elements.docScrollArea) this.elements.docScrollArea.scrollTop = 0;
		this.renderWelcome();
		this.updateScrollUI();
	}

	refreshDangerSummary() {
		const el = this.elements?.dangerStorageSummary;
		if (!el) return;
		try {
			let totalBytes = 0;
			let appKeys = 0;
			for (let i = 0; i < localStorage.length; i++) {
				const k = localStorage.key(i);
				if (k && (k.startsWith("mdv_") || k.startsWith("mdviewer_"))) {
					appKeys++;
					totalBytes += (k.length + (localStorage.getItem(k) || "").length) * 2;
				}
			}
			const kb = (totalBytes / 1024).toFixed(1);
			const docKey = MDVStorageUtils.getDocKey();
			const overrides = this.diagramEngine.layoutStore?.getOverrideCount() || 0;
			el.textContent = `Current doc: "${docKey}" · Custom diagrams: ${overrides} · ${appKeys} storage keys (~${kb} KB)`;
		} catch {
			el.textContent = "Unable to inspect localStorage.";
		}
	}

	bindDangerZoneActions() {
		this.elements.btnDangerClearDoc?.addEventListener("click", async () => {
			const docKey = MDVStorageUtils.getDocKey();
			const ok = await MDVDomUtils.showConfirmDialog(
				"🧹 Clear Current Document Setup?",
				`This will remove all saved customizations for "${docKey}":`,
				[
					"Per-diagram custom style, direction, font, and spacing overrides",
					"Drag-resized diagram and image widths",
					"Moved diagram node positions (layouts)"
				],
				"Yes, Clear Current Doc",
				{ danger: true }
			);
			if (!ok) return;
			this.clearCurrentDocSetup();
		});

		this.elements.btnDangerClearAllDocs?.addEventListener("click", async () => {
			const ok = await MDVDomUtils.showConfirmDialog(
				"📂 Clear All Documents & Folders?",
				"This will wipe cached data for ALL current and previous documents/folders:",
				[
					"Last opened document & folder file list",
					"All per-diagram overrides across every document",
					"All resized diagram/image sizes across every document",
					"All moved diagram node layouts & print/rotate/skip prefs"
				],
				"Yes, Clear All Docs",
				{ danger: true }
			);
			if (!ok) return;
			this.clearAllDocsAndFoldersSetup();
		});

		this.elements.btnDangerResetPrefs?.addEventListener("click", async () => {
			const ok = await MDVDomUtils.showConfirmDialog(
				"🎨 Reset Global Preferences?",
				"This will reset global appearance and diagram defaults:",
				[
					"Global Diagram Style, Curve, Direction, Spacing, Font & Toggles",
					"Theme, Font Family, Font Scale & Text Alignment",
					"Code Block Theme, Background, Tab Size & Line Numbers"
				],
				"Yes, Reset Preferences",
				{ danger: true }
			);
			if (!ok) return;
			this.resetGlobalPrefs();
		});

		this.elements.btnDangerFactoryReset?.addEventListener("click", async () => {
			const ok = await MDVDomUtils.showConfirmDialog(
				"☢️ Factory Reset Entire App?",
				"WARNING: This permanently deletes ALL app data in localStorage and reloads the page:",
				[
					"All saved folders, documents, and scroll positions",
					"All diagram layouts, overrides, sizes, and print settings",
					"All global themes, typography, and editor preferences"
				],
				"Yes, Factory Reset",
				{ danger: true }
			);
			if (!ok) return;
			this.factoryResetStorage();
		});
	}

	async clearCurrentDocSetup() {
		const docKey = MDVStorageUtils.getDocKey();
		const removeDocKey = (storageKey) => {
			const all = MDVStorageUtils.getJson(storageKey, {});
			if (all && all[docKey]) {
				delete all[docKey];
				MDVStorageUtils.setJson(storageKey, all);
			}
		};
		this.diagramEngine.layoutStore?.clearAllDiagramOverrides();
		removeDocKey(this.diagramEngine.layoutStore?.layoutsStorageKey || "mdviewer_diagram_layouts");
		removeDocKey(MediaResizer?.storageKey || "mdv_media_sizes");
		this.diagramSettings?.syncUniformAllButton();
		this.refreshDangerSummary();
		this.panelManager?.open(null);
		if (this.currentMarkdown) {
			await this.renderMarkdown(this.currentMarkdown, { forceRenderDiagrams: true });
		}
	}

	clearAllDocsAndFoldersSetup() {
		const keysToRemove = [
			"mdviewer_diagram_layouts",
			"mdv_mermaid_diagram_overrides",
			"mdv_media_sizes",
			"mdviewer_print_prefs"
		];
		keysToRemove.forEach((k) => MDVStorageUtils.removeItem(k));
		this.clearSavedDocument();
		this.diagramSettings?.syncUniformAllButton();
		this.refreshDangerSummary();
		this.panelManager?.open(null);
	}

	resetGlobalPrefs() {
		const prefKeys = [
			"mdv_mermaid_style",
			"mdv_mermaid_look",
			"mdv_mermaid_settings",
			"mdviewer_diagram_layout_mode",
			"mdviewer_theme",
			"mdviewer_font_family",
			"mdviewer_font_size_pct",
			"mdviewer_text_align",
			"mdviewer_code_theme",
			"mdviewer_code_bg",
			"mdviewer_code_line_numbers",
			"mdviewer_tab_size",
			"mdviewer_soft_breaks"
		];
		prefKeys.forEach((k) => MDVStorageUtils.removeItem(k));
		window.location.reload();
	}

	factoryResetStorage() {
		try {
			const keys = [];
			for (let i = 0; i < localStorage.length; i++) {
				const k = localStorage.key(i);
				if (k && (k.startsWith("mdv_") || k.startsWith("mdviewer_"))) {
					keys.push(k);
				}
			}
			keys.forEach((k) => localStorage.removeItem(k));
		} catch {
			// Ignore storage errors.
		}
		window.location.reload();
	}

	updateScrollUI() {
		const { docScrollArea, scrollProgressFill, btnScrollTop, scrollTopPct } = this.elements;
		if (!docScrollArea) return;
		const { scrollTop, scrollHeight, clientHeight } = docScrollArea;
		const maxScroll = scrollHeight - clientHeight;
		const pct = maxScroll > 0 ? Math.min(100, Math.max(0, (scrollTop / maxScroll) * 100)) : 0;
		if (scrollProgressFill) {
			scrollProgressFill.style.transform = `scaleX(${pct / 100})`;
			scrollProgressFill.style.setProperty("--scroll-pct", `${pct}%`);
			const track = scrollProgressFill.parentElement;
			if (track) {
				track.classList.add("is-scrolling");
				clearTimeout(track._scrollSloshTimer);
				track._scrollSloshTimer = setTimeout(() => {
					track.classList.remove("is-scrolling");
				}, 260);
			}
		}
		if (btnScrollTop) {
			btnScrollTop.style.setProperty("--scroll-pct", `${pct}%`);
			btnScrollTop.classList.toggle("visible", scrollTop > 200);
		}
		if (scrollTopPct) scrollTopPct.textContent = `${Math.round(pct)}%`;
		if (this.currentMarkdown) {
			MarkdownTocBuilder.updateActive(this.elements.docContainer, this.elements.tocList, docScrollArea);
		}
	}

	async renderMarkdown(markdownText, { forceRenderDiagrams = false } = {}) {
		this.setDocType("markdown");
		void this.pdfViewer?.destroyActive();
		this.currentMarkdown = markdownText;
		this.liveEditor.setValue(markdownText);
		this.updateDocStats(markdownText);
		const { docContainer, docScrollArea, tocList } = this.elements;
		const prevScrollTop = docScrollArea ? docScrollArea.scrollTop : 0;

		try {
			const activeName = this.elements?.currentFileTitle?.textContent || "";
			const formatted = DocumentFormatter.format(activeName, markdownText);
			const docType = formatted.kind === "code" ? "code" : formatted.kind === "text" ? "text" : "markdown";
			this.setDocType(docType);

			if (formatted.kind === "text") {
				docContainer.innerHTML = formatted.html;
				this.markdownEnhancer.codeBlockEnhancer.enhance(docContainer);
				CodeDocumentEnhancer.enhance(docContainer, formatted, markdownText);
				if (tocList) {
					tocList.innerHTML = `<div class="nav-empty-hint">${I18n.t("dialogs.tocPlainText")}</div>`;
				}
				if (docScrollArea && prevScrollTop > 0) docScrollArea.scrollTop = prevScrollTop;
				return;
			}

			const pre = MarkdownPreprocessor.preprocessMarkdown(formatted.markdown);
			await ensureEmojiSupport(pre.markdown);
			const softBreaks = document.documentElement.dataset.softBreaks === "true";
			const rawHtml = marked.parse(pre.markdown, { breaks: softBreaks });

			HtmlSanitizer.sanitizeAndInsert(docContainer, rawHtml);
			const fmCard = MarkdownPreprocessor.buildFrontmatterCard(pre.frontmatter);
			if (fmCard) docContainer.prepend(fmCard);
			const fnSection = MarkdownPreprocessor.buildFootnotesSection(
				pre.footnotes,
				(txt) => (typeof marked.parseInline === "function" ? marked.parseInline(txt) : txt)
			);
			if (fnSection) docContainer.appendChild(fnSection);
			HtmlSanitizer.protectCurrencyDollars(docContainer);

			if (hasMathSyntax(docContainer)) {
				const renderMathInElement = await loadKatexAutoRender();
				renderMathInElement(docContainer, {
					delimiters: this.config.katexDelimiters,
					throwOnError: false,
					macros: {
						"\\R": "\\mathbb{R}",
						"\\N": "\\mathbb{N}",
						"\\Z": "\\mathbb{Z}",
						"\\Q": "\\mathbb{Q}",
						"\\C": "\\mathbb{C}"
					}
				});
			}

			const useLazy = !this.printManager.isA4View && !forceRenderDiagrams;
			await this.diagramEngine.renderInContainer(docContainer, { lazy: useLazy });
			this.printManager.enhanceDiagramsForPrint(docContainer);
			this.markdownEnhancer.enhanceAll(docContainer, tocList, {
				onHeadingSelect: () => this.panelManager.open(null),
				onTaskToggle: (taskIndex, checked) => this.handleTaskToggle(taskIndex, checked),
				resolveImageUrl: (src) => this.fileManager.resolveImageUrl(src),
				onOpenRelativeFile: (href) => this.fileManager.openByRelativePath(href)
			});
			CodeDocumentEnhancer.enhance(docContainer, formatted, markdownText);

			const hashLine = window.location.hash.match(/^#L(\d+)$/i);
			if (hashLine) {
				const targetRow = docContainer.querySelector(`.code-line-row[data-line="${hashLine[1]}"]`);
				if (targetRow) {
					targetRow.classList.add("is-line-targeted");
					setTimeout(() => targetRow.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
				}
			}

			if (this.printManager.isA4View) {
				docContainer.querySelectorAll(".diagram-wrapper").forEach((w) => {
					const m = w.querySelector(".mermaid");
					const s = w.querySelector("svg");
					if (m) { m.style.width = ""; m.style.height = ""; }
					if (s) s.style.transform = "";
				});
				this.printManager.applyA4Pagination();
				this.diagramEngine.fitAll(docContainer);
				this.printManager.applyA4Pagination();
			}

			this.themeManager.syncCodeMixedState();
			if (docScrollArea && prevScrollTop > 0) docScrollArea.scrollTop = prevScrollTop;
			this.updateScrollUI();
			if (this.elements.quickSearchInput?.value) {
				this.docSearch.search(docContainer, this.elements.quickSearchInput.value);
			}
			this.diagramStatusPanel?.analyze(docContainer, this.printManager.isA4View);
		} catch (err) {
			docContainer.innerHTML = `<div class="error-banner">Error parsing markdown: ${err.message}</div>`;
		}
	}

	updateDocStats(markdownText) {
		const el = this.elements?.docStatsPill;
		if (!el) return;
		const text = (markdownText || "").trim();
		if (!text) {
			el.innerHTML = `<span>📝 0 words</span><span>·</span><span>⏱ 0 min</span><span>·</span><span>0 lines</span>`;
			return;
		}
		const lines = text.split(/\r?\n/).length;
		const { words, headings, codeBlocks, links } = collectAstStats(text);
		const mins = Math.max(1, Math.ceil(words / 200));
		el.title = `${headings} headings · ${codeBlocks} code blocks · ${links} links`;
		el.innerHTML = `<span>📝 ${words.toLocaleString()} words</span><span>·</span><span>⏱ ${mins} min</span><span>·</span><span>${lines.toLocaleString()} lines</span>`;
	}

	handleEditorChange(newText) {
		this.currentMarkdown = newText;
		this.setUnsavedChanges(true);
		const title = this.elements?.currentFileTitle?.textContent || "untitled.md";
		this.fileManager.updateActiveContent(newText);
		const prevScroll = this.elements?.docScrollArea?.scrollTop || 0;
		this.storageManager.saveLastDocument(title, newText, this.fileManager.activeIndex);
		this.storageManager.saveScrollTop(prevScroll);
		void this.renderMarkdown(newText);
	}

	createNewDocument() {
		const template = "# New Document\n\nStart writing Markdown here...\n\n- [ ] First task\n";
		this.elements.currentFileIcon.textContent = "📄";
		this.elements.currentFileTitle.textContent = "untitled.md";
		this.fileManager.restoreEntries(
			[{ name: "untitled.md", fileName: "untitled.md", content: template }],
			"New Document (1)",
			0
		);
		this.setUnsavedChanges(true);
		this.storageManager.saveLastDocument("untitled.md", template, 0);
		void this.renderMarkdown(template);
		this.liveEditor.focus();
	}

	setUnsavedChanges(dirty) {
		this.hasUnsavedChanges = Boolean(dirty);
		const btn = this.elements?.btnSaveDoc;
		if (!btn) return;
		btn.disabled = !this.currentMarkdown || !this.hasUnsavedChanges;
		btn.classList.toggle("has-unsaved", this.hasUnsavedChanges);
		btn.textContent = this.hasUnsavedChanges ? "💾 Save *" : "💾 Save";
	}

	handleTaskToggle(taskIndex, checked) {
		if (!this.currentMarkdown) return;
		const updated = TaskListEditor.updateMarkdownTask(this.currentMarkdown, taskIndex, checked);
		if (updated === this.currentMarkdown) return;
		this.currentMarkdown = updated;
		this.setUnsavedChanges(true);
		const title = this.elements?.currentFileTitle?.textContent || "document.md";
		this.fileManager.updateActiveContent(updated);
		const prevScroll = this.elements?.docScrollArea?.scrollTop || 0;
		this.storageManager.saveLastDocument(title, updated, this.fileManager.activeIndex);
		this.storageManager.saveScrollTop(prevScroll);
	}

	async saveCurrentDocument() {
		if (!this.currentMarkdown) return;
		const fileName = this.elements?.currentFileTitle?.textContent || "document.md";
		const btn = this.elements?.btnSaveDoc;
		const result = await this.fileManager.saveActiveFile(fileName, this.currentMarkdown);
		if (!result?.saved) return;
		this.setUnsavedChanges(false);
		if (btn) {
			btn.textContent = result.method === "direct" ? "✅ Saved" : "⬇ Saved";
			setTimeout(() => {
				if (!this.hasUnsavedChanges) btn.textContent = "💾 Save";
			}, 1800);
		}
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
				<button id="btn-welcome-open" class="btn-primary" type="button">📁 Open Markdown File(s)</button>
			</div>
			<div class="welcome-about-row" style="display:flex;justify-content:center;margin-top:14px;">
				<button id="btn-welcome-about" type="button" title="Open README.md" style="padding:10px 20px;font-size:var(--fs-md);font-weight:var(--fw-semibold);">📖 About</button>
			</div>
		`;
		document.getElementById("btn-welcome-open")?.addEventListener("click", () => {
			this.elements.universalFileInput?.click();
		});
		document.getElementById("btn-welcome-about")?.addEventListener("click", async () => {
			try {
				const res = await fetch("README.md");
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				const mdText = await res.text();
				if (/^\s*<!doctype\s+html/i.test(mdText)) {
					throw new Error("Received HTML fallback instead of README.md");
				}
				this.elements.currentFileIcon.textContent = "📄";
				this.elements.currentFileTitle.textContent = "README.md";
				this.setUnsavedChanges(false);
				this.storageManager.saveLastDocument("README.md", mdText, 0);
				if (this.elements.docScrollArea) this.elements.docScrollArea.scrollTop = 0;
				await this.renderMarkdown(mdText);
			} catch {
				MDVDomUtils?.showConfirmDialog(
					"📖 About (README.md)",
					"Could not fetch README.md directly (this can happen on file:// due to browser security). Open README.md using the Open File button instead.",
					[],
					"OK"
				);
			}
		});
	}
}

export function bootMarkdownViewerApp() {
	const app = new MarkdownViewerApp(MDViewerConfig);
	app.start();
	return app;
}
