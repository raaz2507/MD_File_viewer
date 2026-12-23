/**
 * Manages 3-way Workspace Mode (View | Split | Edit), split-pane Markdown textarea,
 * and Editor Controls panel actions (Format, Insert, Find & Replace, Sync Scroll) (SRP).
 */
export class LiveMarkdownEditor {
	constructor({ onContentChange, onNewDocument }) {
		this.onContentChange = onContentChange;
		this.onNewDocument = onNewDocument;
		this.debounceTimer = null;
		this.mode = "view";
		this.syncScrollEnabled = true;
		this.wordWrapEnabled = true;
		this.isSyncingScroll = false;
	}

	init(elements) {
		this.mainContent = elements.mainContent;
		this.modeSlider = elements.workspaceModeSlider;
		this.textarea = elements.liveEditorTextarea;
		this.docScrollArea = elements.docScrollArea;
		this.formatToolbar = elements.editorFormatToolbar;
		this.insertToolbar = elements.editorInsertToolbar;
		this.btnNew = elements.btnEditorNew;
		this.btnUndo = elements.btnEditorUndo;
		this.btnRedo = elements.btnEditorRedo;
		this.findInput = elements.editorFindInput;
		this.replaceInput = elements.editorReplaceInput;
		this.btnReplace = elements.btnEditorReplace;
		this.btnReplaceAll = elements.btnEditorReplaceAll;
		this.btnSyncScroll = elements.btnEditorSyncScroll;
		this.btnWrap = elements.btnEditorWrap;

		this.modeSlider?.querySelectorAll(".view-mode-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				this.setWorkspaceMode(btn.dataset.workspaceMode || "view");
			});
		});

		this.textarea?.addEventListener("input", () => {
			clearTimeout(this.debounceTimer);
			this.debounceTimer = setTimeout(() => {
				this.onContentChange?.(this.textarea.value);
			}, 250);
		});

		this.textarea?.addEventListener("keydown", (e) => {
			if (e.key === "Tab") {
				e.preventDefault();
				this.insertAtCursor("  ");
			}
		});

		this.textarea?.addEventListener("scroll", () => {
			if (!this.syncScrollEnabled || this.mode !== "split" || this.isSyncingScroll || !this.docScrollArea) return;
			const maxTa = this.textarea.scrollHeight - this.textarea.clientHeight;
			const maxDoc = this.docScrollArea.scrollHeight - this.docScrollArea.clientHeight;
			if (maxTa <= 0 || maxDoc <= 0) return;
			this.isSyncingScroll = true;
			this.docScrollArea.scrollTop = (this.textarea.scrollTop / maxTa) * maxDoc;
			requestAnimationFrame(() => {
				this.isSyncingScroll = false;
			});
		}, { passive: true });

		[this.formatToolbar, this.insertToolbar].forEach((bar) => {
			bar?.querySelectorAll("[data-md-action]").forEach((btn) => {
				btn.addEventListener("click", () => {
					if (this.mode === "view") this.setWorkspaceMode("split");
					this.applyFormat(btn.dataset.mdAction);
				});
			});
		});

		this.btnNew?.addEventListener("click", () => {
			if (this.mode === "view") this.setWorkspaceMode("split");
			this.onNewDocument?.();
		});

		this.btnUndo?.addEventListener("click", () => {
			if (!this.textarea) return;
			if (this.mode === "view") this.setWorkspaceMode("split");
			this.textarea.focus();
			document.execCommand("undo");
			this.triggerChange();
		});

		this.btnRedo?.addEventListener("click", () => {
			if (!this.textarea) return;
			if (this.mode === "view") this.setWorkspaceMode("split");
			this.textarea.focus();
			document.execCommand("redo");
			this.triggerChange();
		});

		this.btnReplace?.addEventListener("click", () => this.replaceText(false));
		this.btnReplaceAll?.addEventListener("click", () => this.replaceText(true));

		this.btnSyncScroll?.addEventListener("click", () => {
			this.syncScrollEnabled = !this.syncScrollEnabled;
			this.btnSyncScroll.classList.toggle("active", this.syncScrollEnabled);
			this.btnSyncScroll.setAttribute("aria-pressed", String(this.syncScrollEnabled));
		});

		this.btnWrap?.addEventListener("click", () => {
			this.wordWrapEnabled = !this.wordWrapEnabled;
			this.btnWrap.classList.toggle("active", this.wordWrapEnabled);
			this.btnWrap.setAttribute("aria-pressed", String(this.wordWrapEnabled));
			this.textarea?.classList.toggle("no-wrap", !this.wordWrapEnabled);
		});

		this.setWorkspaceMode(this.mode);
	}

	setWorkspaceMode(mode) {
		const valid = ["view", "split", "edit"].includes(mode) ? mode : "view";
		this.mode = valid;
		if (this.mainContent) this.mainContent.dataset.workspaceMode = valid;
		if (this.modeSlider) {
			this.modeSlider.dataset.workspaceMode = valid;
			this.modeSlider.querySelectorAll(".view-mode-btn").forEach((btn) => {
				btn.setAttribute("aria-checked", String(btn.dataset.workspaceMode === valid));
			});
		}
		if (valid !== "view") {
			requestAnimationFrame(() => this.textarea?.focus());
		}
		if (this.btnSyncScroll) {
			const canSync = valid === "split";
			this.btnSyncScroll.disabled = !canSync;
			this.btnSyncScroll.style.opacity = canSync ? "" : "0.45";
			this.btnSyncScroll.title = canSync ? "Sync Editor & Preview Scroll" : "Enable Split mode to use Sync Scroll";
		}
	}

	replaceText(replaceAll) {
		const ta = this.textarea;
		const findVal = this.findInput?.value || "";
		const repVal = this.replaceInput?.value || "";
		if (!ta || !findVal) return;

		if (this.mode === "view") this.setWorkspaceMode("split");
		const text = ta.value;
		if (replaceAll) {
			if (!text.includes(findVal)) return;
			ta.value = text.split(findVal).join(repVal);
			this.triggerChange();
			return;
		}

		const fromIdx = ta.selectionEnd || 0;
		let idx = text.indexOf(findVal, fromIdx);
		if (idx === -1) idx = text.indexOf(findVal, 0);
		if (idx === -1) return;

		ta.setRangeText(repVal, idx, idx + findVal.length, "select");
		ta.focus();
		this.triggerChange();
	}

	setValue(text) {
		if (!this.textarea) return;
		if (this.textarea.value !== (text || "")) {
			this.textarea.value = text || "";
		}
	}

	focus() {
		this.textarea?.focus();
	}

	insertAtCursor(snippet) {
		const ta = this.textarea;
		if (!ta) return;
		const start = ta.selectionStart;
		const end = ta.selectionEnd;
		ta.setRangeText(snippet, start, end, "end");
		ta.focus();
		this.triggerChange();
	}

	wrapSelection(before, after, placeholder) {
		const ta = this.textarea;
		if (!ta) return;
		const start = ta.selectionStart;
		const end = ta.selectionEnd;
		const selected = ta.value.slice(start, end) || placeholder;
		const replacement = `${before}${selected}${after}`;
		ta.setRangeText(replacement, start, end, "select");
		ta.setSelectionRange(start + before.length, start + before.length + selected.length);
		ta.focus();
		this.triggerChange();
	}

	prefixLine(prefix) {
		const ta = this.textarea;
		if (!ta) return;
		const start = ta.selectionStart;
		const lineStart = ta.value.lastIndexOf("\n", start - 1) + 1;
		ta.setRangeText(prefix, lineStart, lineStart, "end");
		ta.focus();
		this.triggerChange();
	}

	applyFormat(action) {
		const templates = {
			bold: () => this.wrapSelection("**", "**", "bold text"),
			italic: () => this.wrapSelection("*", "*", "italic text"),
			h1: () => this.prefixLine("# "),
			h2: () => this.prefixLine("## "),
			h3: () => this.prefixLine("### "),
			code: () => this.wrapSelection("`", "`", "code"),
			codeblock: () => this.wrapSelection("\n```javascript\n", "\n```\n", "// code here"),
			link: () => this.wrapSelection("[", "](https://example.com)", "link text"),
			image: () => this.wrapSelection("![", "](image.png)", "alt text"),
			task: () => this.prefixLine("- [ ] "),
			table: () =>
				this.insertAtCursor(
					"\n| Column 1 | Column 2 |\n| :--- | :--- |\n| Value 1 | Value 2 |\n"
				),
			callout: () => this.insertAtCursor("\n> [!NOTE]\n> Write note here.\n"),
			mermaid: () =>
				this.insertAtCursor(
					"\n```mermaid\nflowchart TD\n    A[Start] --> B[End]\n```\n"
				),
			math: () => this.insertAtCursor("\n$$\nE = mc^2\n$$\n")
		};
		templates[action]?.();
	}

	triggerChange() {
		clearTimeout(this.debounceTimer);
		this.onContentChange?.(this.textarea?.value || "");
	}
}
