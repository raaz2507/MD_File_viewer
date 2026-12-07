/**
 * Main Application Orchestrator for Universal MD Reader (OOP + SRP).
 */
class MarkdownViewerApp {
	constructor(config) {
		this.config = config;
		this.currentMarkdown = "";
		this.diagramEngine = new window.DiagramEngine(config.diagram);
		this.themeManager = new window.ThemePreferenceManager(config, (mermaidTheme) => {
			this.diagramEngine.configureMermaid(mermaidTheme);
			if (this.currentMarkdown) void this.renderMarkdown(this.currentMarkdown);
		});
		this.fileManager = new window.FileNavigationManager(config, (fileName, content, fileIndex = 0) => {
			this.elements.currentFileIcon.textContent = "📄";
			this.elements.currentFileTitle.textContent = fileName;
			this.saveLastDocument(fileName, content, fileIndex);
			this.openPanel(null);
			if (this.elements.docScrollArea) this.elements.docScrollArea.scrollTop = 0;
			void this.renderMarkdown(content);
		});
	}

	start() {
		this.elements = {
			sidebar: document.getElementById("sidebar"),
			outlinePanel: document.getElementById("outline-panel"),
			panelBackdrop: document.getElementById("panel-backdrop"),
			btnCollapseSidebar: document.getElementById("btn-collapse-sidebar"),
			btnExpandSidebar: document.getElementById("btn-expand-sidebar"),
			btnCollapseOutline: document.getElementById("btn-collapse-outline"),
			btnToggleOutline: document.getElementById("btn-toggle-outline"),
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
			btnFitAll: document.getElementById("btn-fit-all"),
			btnPrint: document.getElementById("btn-print"),
			themeSlider: document.getElementById("theme-slider"),
			selectFontFamily: document.getElementById("select-font-family"),
			fontSizePopoverWrap: document.getElementById("font-size-popover-wrap"),
			btnFontSizeToggle: document.getElementById("btn-font-size-toggle"),
			fontSizeDropdown: document.getElementById("font-size-dropdown"),
			fontSizeSlider: document.getElementById("font-size-slider"),
			btnFontReset: document.getElementById("btn-font-reset"),
			fontSizeLabel: document.getElementById("font-size-label")
		};

		this.themeManager.init(this.elements);
		this.diagramEngine.configureMermaid(this.themeManager.getMermaidTheme());
		this.fileManager.init(this.elements);
		this.bindGlobalActions();
		void this.restoreLastDocument();
	}

	saveLastDocument(fileName, content, fileIndex = 0) {
		const storage = this.config.storage;
		if (!storage) return;
		try {
			if (content.length <= storage.maxDocBytes) {
				localStorage.setItem(storage.lastDocTitle, fileName);
				localStorage.setItem(storage.lastDocContent, content);
				localStorage.setItem(storage.lastActiveIdx, String(fileIndex));
			} else {
				localStorage.removeItem(storage.lastDocTitle);
				localStorage.removeItem(storage.lastDocContent);
			}
			localStorage.setItem(storage.lastScrollTop, "0");
		} catch {
			// Ignore storage quota or security restrictions.
		}
	}

	async restoreLastDocument() {
		const storage = this.config.storage;
		try {
			const savedFilesRaw = storage ? localStorage.getItem(storage.lastFiles) : null;
			const savedIdx = storage ? Number(localStorage.getItem(storage.lastActiveIdx) || "0") : 0;
			const savedContent = storage ? localStorage.getItem(storage.lastDocContent) : null;
			const savedTitle = storage ? localStorage.getItem(storage.lastDocTitle) : null;
			const savedScroll = storage ? Number(localStorage.getItem(storage.lastScrollTop) || "0") : 0;

			if (savedFilesRaw) {
				const parsedFiles = JSON.parse(savedFilesRaw);
				if (Array.isArray(parsedFiles) && parsedFiles.length > 0) {
					const safeIdx = Math.max(0, Math.min(parsedFiles.length - 1, savedIdx));
					this.fileManager.restoreEntries(parsedFiles, `Restored (${parsedFiles.length})`, safeIdx);
				}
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
		const storage = this.config.storage;
		try {
			if (storage) {
				localStorage.removeItem(storage.lastDocTitle);
				localStorage.removeItem(storage.lastDocContent);
				localStorage.removeItem(storage.lastFiles);
				localStorage.removeItem(storage.lastActiveIdx);
				localStorage.removeItem(storage.lastScrollTop);
			}
		} catch {
			// Ignore storage errors.
		}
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
		if (scrollProgressFill) scrollProgressFill.style.width = `${pct}%`;
		if (btnScrollTop) {
			btnScrollTop.style.setProperty("--scroll-pct", `${pct}%`);
			btnScrollTop.classList.toggle("visible", scrollTop > 200);
		}
		if (scrollTopPct) scrollTopPct.textContent = `${roundedPct}%`;
	}

	openPanel(panelName) {
		const { sidebar, outlinePanel, panelBackdrop, btnExpandSidebar, btnToggleOutline } = this.elements;
		const showFiles = panelName === "files";
		const showOutline = panelName === "outline";
		const anyOpen = showFiles || showOutline;

		sidebar?.classList.toggle("open", showFiles);
		sidebar?.setAttribute("aria-hidden", String(!showFiles));
		outlinePanel?.classList.toggle("open", showOutline);
		outlinePanel?.setAttribute("aria-hidden", String(!showOutline));

		btnExpandSidebar?.classList.toggle("active", showFiles);
		btnToggleOutline?.classList.toggle("active", showOutline);
		panelBackdrop?.classList.toggle("open", anyOpen);
	}

	bindGlobalActions() {
		const togglePanel = (name) => {
			const target = name === "files" ? this.elements.sidebar : this.elements.outlinePanel;
			const isOpen = target?.classList.contains("open");
			this.openPanel(isOpen ? null : name);
		};
		this.elements.btnCollapseSidebar?.addEventListener("click", () => this.openPanel(null));
		this.elements.btnCollapseOutline?.addEventListener("click", () => this.openPanel(null));
		this.elements.btnExpandSidebar?.addEventListener("click", () => togglePanel("files"));
		this.elements.btnToggleOutline?.addEventListener("click", () => togglePanel("outline"));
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
		this.elements.btnPrint?.addEventListener("click", () => window.print());
		this.elements.btnReload?.addEventListener("click", () => {
			if (this.currentMarkdown) void this.renderMarkdown(this.currentMarkdown);
			else this.renderWelcome();
		});
		this.elements.btnClearDoc?.addEventListener("click", () => this.clearSavedDocument());
		this.elements.btnScrollTop?.addEventListener("click", () => {
			this.elements.docScrollArea?.scrollTo({ top: 0, behavior: "smooth" });
		});

		let scrollTimer = null;
		this.elements.docScrollArea?.addEventListener("scroll", () => {
			this.updateScrollUI();
			if (!this.currentMarkdown || !this.config.storage?.lastScrollTop) return;
			clearTimeout(scrollTimer);
			scrollTimer = setTimeout(() => {
				try {
					localStorage.setItem(this.config.storage.lastScrollTop, String(this.elements.docScrollArea.scrollTop));
				} catch {
					// Ignore storage errors.
				}
			}, 150);
		});
	}

	async renderMarkdown(markdownText) {
		this.currentMarkdown = markdownText;
		const { docContainer } = this.elements;
		try {
			docContainer.innerHTML = marked.parse(markdownText);
			if (typeof renderMathInElement === "function") {
				renderMathInElement(docContainer, {
					delimiters: this.config.katexDelimiters,
					throwOnError: false
				});
			}
			await this.diagramEngine.renderInContainer(docContainer);
			this.enhanceCodeBlocks(docContainer);
			this.enhanceTables(docContainer);
			this.enhanceCallouts(docContainer);
			this.buildOutline(docContainer);
			this.updateScrollUI();
		} catch (err) {
			docContainer.innerHTML = `<div class="error-banner">Error parsing markdown: ${err.message}</div>`;
		}
	}

	enhanceCodeBlocks(container) {
		container.querySelectorAll("pre code").forEach((codeEl) => {
			if (typeof hljs !== "undefined") {
				hljs.highlightElement(codeEl);
			}
			const pre = codeEl.parentElement;
			if (!pre || pre.querySelector(".btn-copy-code")) return;

			const copyBtn = document.createElement("button");
			copyBtn.type = "button";
			copyBtn.className = "btn-copy-code";
			copyBtn.textContent = "📋 Copy";
			copyBtn.title = "Copy code";
			copyBtn.addEventListener("click", async () => {
				try {
					await navigator.clipboard.writeText(codeEl.textContent || "");
					copyBtn.textContent = "✅ Copied";
				} catch {
					copyBtn.textContent = "❌ Failed";
				}
				setTimeout(() => {
					copyBtn.textContent = "📋 Copy";
				}, 1500);
			});
			pre.appendChild(copyBtn);
		});
	}

	enhanceTables(container) {
		container.querySelectorAll("table").forEach((table) => {
			if (table.parentElement?.classList.contains("table-scroll-wrap")) return;
			const wrap = document.createElement("div");
			wrap.className = "table-scroll-wrap";
			table.parentNode?.insertBefore(wrap, table);
			wrap.appendChild(table);
		});
	}

	enhanceCallouts(container) {
		const calloutMap = {
			NOTE: { icon: "ℹ️", label: "Note", cls: "note" },
			TIP: { icon: "💡", label: "Tip", cls: "tip" },
			IMPORTANT: { icon: "❗", label: "Important", cls: "important" },
			WARNING: { icon: "⚠️", label: "Warning", cls: "warning" },
			CAUTION: { icon: "🛑", label: "Caution", cls: "caution" }
		};

		container.querySelectorAll("blockquote").forEach((bq) => {
			const firstP = bq.querySelector("p");
			if (!firstP) return;
			const match = firstP.innerHTML.match(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*\/?>|\n)?/i);
			if (!match) return;

			const key = match[1].toUpperCase();
			const meta = calloutMap[key];
			firstP.innerHTML = firstP.innerHTML.slice(match[0].length).trim();
			if (!firstP.innerHTML) firstP.remove();

			bq.classList.add("callout", `callout-${meta.cls}`);
			const title = document.createElement("div");
			title.className = "callout-title";
			title.textContent = `${meta.icon} ${meta.label}`;
			bq.prepend(title);
		});
	}

	buildOutline(container) {
		const { tocList } = this.elements;
		if (!tocList) return;
		const headings = Array.from(container.querySelectorAll("h1, h2, h3"));
		if (headings.length === 0) {
			tocList.innerHTML = `<div class="nav-empty-hint">No headings found in this document.</div>`;
			return;
		}

		tocList.innerHTML = `<div class="nav-category">Table of Contents (${headings.length})</div>`;
		headings.forEach((heading, idx) => {
			const level = Number(heading.tagName.slice(1));
			if (!heading.id) {
				const slug = (heading.textContent || "")
					.toLowerCase()
					.replace(/[^\w\s-]/g, "")
					.trim()
					.replace(/\s+/g, "-");
				heading.id = slug ? `${slug}-${idx}` : `section-${idx}`;
			}

			const item = document.createElement("button");
			item.type = "button";
			item.className = `nav-item toc-item toc-level-${level}`;
			item.title = heading.textContent || "";

			const label = document.createElement("span");
			label.className = "label";
			label.textContent = heading.textContent || "";

			item.appendChild(label);
			item.addEventListener("click", () => {
				heading.scrollIntoView({ behavior: "smooth", block: "start" });
				this.openPanel(null);
			});
			tocList.appendChild(item);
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
