import hljs from "../core/hljs-setup.js";
import { MDViewerConfig } from "../config.js";
import { MDVDomUtils } from "../core/dom-utils.js";
import { MDVStorageUtils } from "../core/storage-utils.js";

/**
 * Enhances code blocks with syntax/pseudocode highlighting, per-block theme/bg overrides,
 * line-wrap toggle, and copy controls (SRP + DRY).
 */
export class CodeBlockEnhancer {
	constructor() {
		document.addEventListener("mdviewer:tab-size-change", (e) => {
			const size = Number(e.detail?.tabSize) === 2 ? 2 : 4;
			document.querySelectorAll(".doc-container .code-block-wrap").forEach((wrap) => {
				this.applyTabIndent(wrap, size);
			});
		});
		document.addEventListener("mdviewer:line-num-format-change", () => {
			this.refreshAllLineNumbers();
		});
	}

	get overridesStorageKey() {
		return MDViewerConfig?.storage?.codeBlockOverrides || "mdviewer_code_block_overrides";
	}

	enhance(container) {
		const codeThemes = MDViewerConfig?.codeThemes || {
			"vscode-light": "VS Code Light",
			"github-light": "GitHub Light",
			notepadpp: "Notepad++",
			"vscode-dark": "VS Code Dark",
			"github-dark": "GitHub Dark"
		};
		const codeBackgrounds = MDViewerConfig?.codeBackgrounds || {
			transparent: "BG: Transparent",
			"soft-light": "BG: Soft Light",
			white: "BG: White",
			"vscode-dark": "BG: VS Code Dark",
			"github-dark": "BG: GitHub Dark"
		};

		let codeBlockIdx = 0;
		container.querySelectorAll("pre code").forEach((codeEl) => {
			if (codeEl.closest(".diagram-wrapper")) return;
			const rawLangClass = [...codeEl.classList].find((c) => c.startsWith("language-")) || "";
			const langMatch = rawLangClass.match(/^language-([^{]+)(?:\{([\d,-]+)\})?$/i);
			const lang = langMatch?.[1]?.toLowerCase();
			const highlightSpec = langMatch?.[2] || "";
			if (highlightSpec && lang) {
				codeEl.classList.remove(rawLangClass);
				codeEl.classList.add(`language-${lang}`);
			}
			const isExplicitPlain = lang === "text" || lang === "plaintext" || lang === "txt" || lang === "pseudocode";
			let displayLang = lang;
			if (isExplicitPlain) {
				this.highlightPseudocode(codeEl);
			} else if (!lang) {
				const sample = codeEl.textContent || "";
				const autoResult = sample.trim().length >= 16 ? hljs.highlightAuto(sample, hljs.listLanguages()) : null;
				if (autoResult && autoResult.language && autoResult.language !== "plaintext" && autoResult.relevance >= 5) {
					codeEl.innerHTML = autoResult.value;
					codeEl.classList.add("hljs", `language-${autoResult.language}`);
					displayLang = autoResult.language;
				} else {
					this.highlightPseudocode(codeEl);
				}
			} else if (hljs.getLanguage(lang)) {
				hljs.highlightElement(codeEl);
			}
			const pre = codeEl.parentElement;
			if (!pre || pre.parentElement?.classList.contains("code-block-wrap")) return;

			const wrap = document.createElement("div");
			wrap.className = "code-block-wrap";
			const blockIdx = String(++codeBlockIdx);
			wrap.dataset.codeIndex = blockIdx;
			wrap.dataset.codeLang = (displayLang || "CODE").toUpperCase();
			const savedOverride = this.getBlockOverride(blockIdx);
			if (savedOverride?.theme) wrap.dataset.codeTheme = savedOverride.theme;
			if (savedOverride?.bg) wrap.dataset.codeBg = savedOverride.bg;
			pre.parentNode?.insertBefore(wrap, pre);
			wrap.appendChild(pre);
			wrap._rawCodeText = codeEl.textContent || "";
			wrap._baseIndentUnit = this.detectIndentUnit(wrap._rawCodeText);
			wrap._baseHighlightedHtml = codeEl.innerHTML;
			wrap._highlightedSet = this.parseHighlightSpec(highlightSpec);
			const activeTabSize = Number(getComputedStyle(document.documentElement).getPropertyValue("--code-tab-size")) || 4;
			this.applyTabIndent(wrap, activeTabSize === 2 ? 2 : 4);

			const cornerActions = document.createElement("div");
			cornerActions.className = "code-corner-actions";

			const langBadge = document.createElement("span");
			langBadge.className = "code-lang-badge";
			langBadge.textContent = (lang || "CODE").toUpperCase();

			const btnGear = document.createElement("button");
			btnGear.type = "button";
			btnGear.className = "btn-code-controls";
			btnGear.innerHTML = `<span class="mdv-icon mdv-icon--sliders" aria-hidden="true"></span>`;
			btnGear.title = "Code Block Controls";
			btnGear.setAttribute("aria-label", "Code Block Controls");

			const btnQuickCopy = document.createElement("button");
			btnQuickCopy.type = "button";
			btnQuickCopy.className = "btn-code-quick-copy";
			btnQuickCopy.innerHTML = `<span class="mdv-icon mdv-icon--copy" aria-hidden="true"></span>`;
			btnQuickCopy.title = "Copy code";
			btnQuickCopy.setAttribute("aria-label", "Copy code");

			cornerActions.append(langBadge, btnGear, btnQuickCopy);
			wrap.appendChild(cornerActions);

			const panel = document.createElement("div");
			panel.className = "code-control-panel";
			panel.hidden = true;

			const title = document.createElement("span");
			title.className = "code-panel-title";
			title.textContent = `💻 ${(lang || "CODE").toUpperCase()}`;

			const themeSelect = document.createElement("select");
			themeSelect.className = "code-panel-theme-select";
			themeSelect.title = "Code Block Theme";
			const activeTheme = wrap.dataset.codeTheme || document.documentElement.dataset.codeTheme || "vscode-light";
			MDVDomUtils.populateSelect(themeSelect, codeThemes, (label) => label, activeTheme);
			themeSelect.addEventListener("change", (e) => {
				const next = e.target.value;
				const globalTheme = document.documentElement.dataset.codeTheme || "vscode-light";
				if (next === globalTheme) {
					delete wrap.dataset.codeTheme;
					this.saveBlockOverride(blockIdx, "theme", null);
				} else {
					wrap.dataset.codeTheme = next;
					this.saveBlockOverride(blockIdx, "theme", next);
				}
				document.dispatchEvent(new CustomEvent("mdviewer:code-override-change"));
			});

			const bgSelect = document.createElement("select");
			bgSelect.className = "code-panel-bg-select";
			bgSelect.title = "Code Block Background";
			const activeBg = wrap.dataset.codeBg || document.documentElement.dataset.codeBg || "transparent";
			MDVDomUtils.populateSelect(bgSelect, codeBackgrounds, (label) => label, activeBg);
			bgSelect.addEventListener("change", (e) => {
				const next = e.target.value;
				const globalBg = document.documentElement.dataset.codeBg || "transparent";
				if (next === globalBg) {
					delete wrap.dataset.codeBg;
					this.saveBlockOverride(blockIdx, "bg", null);
				} else {
					wrap.dataset.codeBg = next;
					this.saveBlockOverride(blockIdx, "bg", next);
				}
				document.dispatchEvent(new CustomEvent("mdviewer:code-override-change"));
			});

			const wrapBtn = document.createElement("button");
			wrapBtn.type = "button";
			wrapBtn.className = "btn-code-wrap";
			wrapBtn.textContent = "↩ Wrap";
			wrapBtn.title = "Toggle line wrapping";
			wrapBtn.setAttribute("aria-pressed", "false");
			wrapBtn.addEventListener("click", () => {
				const isWrapped = pre.classList.toggle("code-wrapped");
				wrapBtn.classList.toggle("active", isWrapped);
				wrapBtn.setAttribute("aria-pressed", String(isWrapped));
			});

			const copyBtn = document.createElement("button");
			copyBtn.type = "button";
			copyBtn.className = "btn-copy-code";
			copyBtn.innerHTML = `<span class="mdv-icon mdv-icon--copy" aria-hidden="true"></span> Copy`;
			copyBtn.title = "Copy code";

			const doCopy = async (targetBtn, defaultHtml) => {
				try {
					await navigator.clipboard.writeText(wrap._rawCodeText || codeEl.textContent || "");
					targetBtn.innerHTML = `<span class="mdv-icon mdv-icon--check" aria-hidden="true"></span>`;
				} catch {
					targetBtn.innerHTML = `<span class="mdv-icon mdv-icon--close" aria-hidden="true"></span>`;
				}
				setTimeout(() => {
					targetBtn.innerHTML = defaultHtml;
				}, 1500);
			};

			btnQuickCopy.addEventListener("click", () => void doCopy(btnQuickCopy, `<span class="mdv-icon mdv-icon--copy" aria-hidden="true"></span>`));
			copyBtn.addEventListener("click", () => void doCopy(copyBtn, `<span class="mdv-icon mdv-icon--copy" aria-hidden="true"></span> Copy`));

			const closeBtn = document.createElement("button");
			closeBtn.type = "button";
			closeBtn.className = "btn-code-panel-close";
			closeBtn.innerHTML = `<span class="mdv-icon mdv-icon--close" aria-hidden="true"></span>`;
			closeBtn.title = "Close Controls";
			closeBtn.addEventListener("click", () => {
				panel.hidden = true;
			});

			btnGear.addEventListener("click", () => {
				themeSelect.value = wrap.dataset.codeTheme || document.documentElement.dataset.codeTheme || "vscode-light";
				bgSelect.value = wrap.dataset.codeBg || document.documentElement.dataset.codeBg || "transparent";
				panel.hidden = !panel.hidden;
			});

			panel.append(title, themeSelect, bgSelect, wrapBtn, copyBtn, closeBtn);
			wrap.appendChild(panel);
		});
	}

	getBlockOverride(blockIdx) {
		const all = MDVStorageUtils.getJson(this.overridesStorageKey, {});
		return all?.[MDVStorageUtils.getDocKey()]?.[blockIdx] || null;
	}

	saveBlockOverride(blockIdx, prop, val) {
		const all = MDVStorageUtils.getJson(this.overridesStorageKey, {});
		const docKey = MDVStorageUtils.getDocKey();
		if (!all[docKey]) all[docKey] = {};
		if (!all[docKey][blockIdx]) all[docKey][blockIdx] = {};
		if (val === null) {
			delete all[docKey][blockIdx][prop];
			if (Object.keys(all[docKey][blockIdx]).length === 0) delete all[docKey][blockIdx];
			if (Object.keys(all[docKey]).length === 0) delete all[docKey];
		} else {
			all[docKey][blockIdx][prop] = val;
		}
		MDVStorageUtils.setJson(this.overridesStorageKey, all);
	}

	highlightPseudocode(codeEl) {
		const raw = codeEl.textContent || "";
		const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
		const tokenRe = /(\/\/[^\n]*)|('[^'\n]*'|"[^"\n]*")|\b(PROCEDURE|FUNCTION|CLASS|IF|THEN|ELSE|ELIF|ENDIF|RETURN|ON|AND|OR|NOT|IN|IS|NULL|TRUE|FALSE|FOR|EACH|WHILE|DO|END|TRY|CATCH|THROW|AWAIT|ASYNC|SELECT|FROM|WHERE|INSERT|INTO|UPDATE|SET|DELETE|PUT|POST|GET|PATCH|ATTACH|TO|NEXT|EXIT)\b|\b([A-Za-z_][A-Za-z0-9_]*)\s*(?=\()|\b([A-Z][a-z]+[A-Z][A-Za-z0-9]*)\b|\b([A-Z][A-Z0-9_]{2,})\b|\b(\d+(?:\.\d+)?)\b|(&lt;-|-&gt;|!=|==|&lt;=|&gt;=)/g;

		const escaped = esc(raw);
		const highlighted = escaped.replace(tokenRe, (match, comment, str, kw, fn, cls, constant, num, op) => {
			if (comment) return `<span class="hljs-comment">${comment}</span>`;
			if (str) return `<span class="hljs-string">${str}</span>`;
			if (kw) return `<span class="hljs-keyword">${kw}</span>`;
			if (fn) return `<span class="hljs-title function_">${fn}</span>`;
			if (cls) return `<span class="hljs-title class_">${cls}</span>`;
			if (constant) return `<span class="hljs-variable constant_">${constant}</span>`;
			if (num) return `<span class="hljs-number">${num}</span>`;
			if (op) return `<span class="hljs-operator">${op}</span>`;
			return match;
		});

		const withParams = highlighted.replace(/\(([^()\n]+)\)/g, (m, inner) => {
			if (inner.includes("<span")) {
				return `(<span class="hljs-params">${inner}</span>)`;
			}
			const coloredArgs = inner.replace(/\b([a-z][A-Za-z0-9_]*)\b/g, `<span class="hljs-params">$1</span>`);
			return `(${coloredArgs})`;
		});

		codeEl.classList.add("hljs");
		codeEl.innerHTML = withParams;
	}

	detectIndentUnit(text) {
		const lines = (text || "").split(/\r?\n/);
		let minSpaces = Infinity;
		for (const line of lines) {
			const m = line.match(/^( +)\S/);
			if (m && m[1].length >= 2 && m[1].length < minSpaces) {
				minSpaces = m[1].length;
			}
		}
		return minSpaces === 2 ? 2 : 4;
	}

	applyTabIndent(wrap, targetTabSize) {
		const pre = wrap?.querySelector("pre");
		const codeEl = pre?.querySelector(":scope > code");
		if (!pre || !codeEl || typeof wrap._baseHighlightedHtml !== "string") return;
		const baseUnit = wrap._baseIndentUnit || 4;
		let html = wrap._baseHighlightedHtml;
		if (baseUnit !== targetTabSize) {
			html = html
				.split("\n")
				.map((lineHtml) =>
					lineHtml.replace(/^( +)/, (spaces) => {
						const level = spaces.length / baseUnit;
						const nextCount = Math.max(1, Math.round(level * targetTabSize));
						return " ".repeat(nextCount);
					})
				)
				.join("\n");
		}
		this.renderLineRows(pre, codeEl, html, wrap._highlightedSet || new Set());
	}

	splitHighlightedHtmlLines(html) {
		const normalized = String(html || "").replace(/\r?\n$/, "");
		const rawLines = normalized.split("\n");
		const openStack = [];
		return rawLines.map((line) => {
			const prefix = openStack.join("");
			const tagRe = /<\/?span\b[^>]*>/gi;
			let match;
			while ((match = tagRe.exec(line)) !== null) {
				if (match[0].startsWith("</")) {
					openStack.pop();
				} else {
					openStack.push(match[0]);
				}
			}
			const suffix = "</span>".repeat(openStack.length);
			return `${prefix}${line}${suffix}`;
		});
	}

	formatLineNumber(index1Based, totalLines) {
		const root = document.documentElement;
		const startRaw = Number(root.dataset.lineNumStart);
		const startNum = Number.isFinite(startRaw) && startRaw >= 0 ? Math.floor(startRaw) : 1;
		const mode = root.dataset.lineNumFormat || "normal";
		const num = startNum + (index1Based - 1);
		if (mode === "pad3") {
			return String(num).padStart(3, "0");
		}
		if (mode === "auto") {
			const maxNum = startNum + Math.max(0, totalLines - 1);
			const width = Math.max(2, String(maxNum).length);
			return String(num).padStart(width, "0");
		}
		return String(num);
	}

	refreshAllLineNumbers() {
		document.querySelectorAll(".doc-container .code-lines-container").forEach((container) => {
			const rows = container.querySelectorAll(":scope > .code-line-row");
			const total = rows.length;
			rows.forEach((row, idx) => {
				const numEl = row.querySelector(":scope > .code-line-num .code-line-num-val");
				if (numEl) numEl.textContent = this.formatLineNumber(idx + 1, total);
			});
		});
	}

	parseHighlightSpec(spec) {
		const set = new Set();
		if (!spec) return set;
		spec.split(",").forEach((part) => {
			const range = part.trim().match(/^(\d+)-(\d+)$/);
			if (range) {
				const start = Number(range[1]);
				const end = Number(range[2]);
				for (let n = start; n <= end && n - start < 500; n++) set.add(n);
			} else if (/^\d+$/.test(part.trim())) {
				set.add(Number(part.trim()));
			}
		});
		return set;
	}

	computeFoldRanges(plainLines, lang = "") {
		const isIndentLang = lang === "python" || lang === "yaml" || lang === "yml";
		const ranges = new Map();
		const indents = plainLines.map((l) => {
			const m = l.match(/^[ \t]*/);
			return m ? m[0].replace(/\t/g, "    ").length : 0;
		});

		for (let i = 0; i < plainLines.length; i++) {
			const trimmed = plainLines[i].trim();
			if (!trimmed) continue;

			if (isIndentLang) {
				if (!trimmed.endsWith(":")) continue;
				const baseIndent = indents[i];
				let end = i;
				for (let j = i + 1; j < plainLines.length; j++) {
					const t = plainLines[j].trim();
					if (!t) continue;
					if (indents[j] > baseIndent) end = j;
					else break;
				}
				if (end > i) ranges.set(i, end);
			} else if (/[{\[]\s*$/.test(trimmed) && !/[}\]]\s*;?\s*$/.test(trimmed)) {
				let depth = 0;
				for (let j = i; j < plainLines.length; j++) {
					for (const ch of plainLines[j]) {
						if (ch === "{" || ch === "[") depth++;
						else if (ch === "}" || ch === "]") depth--;
					}
					if (depth <= 0 && j > i) {
						ranges.set(i, j);
						break;
					}
				}
			}
		}
		return ranges;
	}

	renderLineRows(pre, codeEl, html, highlightedSet = new Set()) {
		const lines = this.splitHighlightedHtmlLines(html);
		const total = Math.max(1, lines.length);
		const wrap = pre.closest(".code-block-wrap");
		const lang = (wrap?.dataset?.codeLang || "").toLowerCase();
		const plainLines = lines.map((h) => h.replace(/<[^>]+>/g, ""));
		const foldRanges = lines.length > 2 ? this.computeFoldRanges(plainLines, lang) : new Map();

		codeEl.innerHTML = "";
		codeEl.classList.add("code-lines-container");
		pre.classList.add("has-line-gutter");

		const rowRefs = [];
		const frag = document.createDocumentFragment();
		lines.forEach((lineHtml, idx) => {
			const lineNum1 = idx + 1;
			const row = document.createElement("div");
			row.className = "code-line-row";
			row.dataset.line = String(lineNum1);
			if (lineNum1 % 2 === 0) row.classList.add("is-even");
			if (highlightedSet.has(lineNum1)) row.classList.add("is-highlighted");

			const numSpan = document.createElement("span");
			numSpan.className = "code-line-num";
			numSpan.title = `Line ${lineNum1} (click to highlight)`;

			const numText = document.createElement("span");
			numText.className = "code-line-num-val";
			numText.textContent = this.formatLineNumber(lineNum1, total);
			numSpan.appendChild(numText);

			const foldEnd = foldRanges.get(idx);
			if (foldEnd !== undefined && foldEnd > idx) {
				const foldBtn = document.createElement("button");
				foldBtn.type = "button";
				foldBtn.className = "code-fold-btn";
				foldBtn.textContent = "▾";
				foldBtn.title = "Fold / Unfold block";
				foldBtn.setAttribute("aria-expanded", "true");
				foldBtn.addEventListener("click", (e) => {
					e.stopPropagation();
					const willFold = !row.classList.contains("is-folded");
					row.classList.toggle("is-folded", willFold);
					foldBtn.textContent = willFold ? "▸" : "▾";
					foldBtn.setAttribute("aria-expanded", String(!willFold));
					if (willFold) {
						row.dataset.foldedSummary = `... (${foldEnd - idx} lines)`;
					} else {
						delete row.dataset.foldedSummary;
					}
					for (let k = idx + 1; k <= foldEnd; k++) {
						rowRefs[k]?.classList.toggle("is-folded-hidden", willFold);
					}
				});
				numSpan.appendChild(foldBtn);
			}

			numSpan.addEventListener("click", () => {
				document.querySelectorAll(".doc-container .code-line-row.is-line-targeted").forEach((el) => {
					el.classList.remove("is-line-targeted");
				});
				row.classList.add("is-line-targeted");
				try {
					history.replaceState(null, "", `#L${lineNum1}`);
				} catch {}
			});

			const textSpan = document.createElement("span");
			textSpan.className = "code-line-text";
			textSpan.innerHTML = lineHtml || " ";

			row.append(numSpan, textSpan);
			rowRefs.push(row);
			frag.appendChild(row);
		});
		codeEl.appendChild(frag);
	}
}
