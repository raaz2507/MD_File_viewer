/**
 * Enhances code blocks with syntax/pseudocode highlighting, per-block theme/bg overrides,
 * line-wrap toggle, and copy controls (SRP + DRY).
 */
class CodeBlockEnhancer {
	get overridesStorageKey() {
		return window.MDViewerConfig?.storage?.codeBlockOverrides || "mdviewer_code_block_overrides";
	}

	enhance(container) {
		const codeThemes = window.MDViewerConfig?.codeThemes || {
			"vscode-light": "VS Code Light",
			"github-light": "GitHub Light",
			notepadpp: "Notepad++",
			"vscode-dark": "VS Code Dark",
			"github-dark": "GitHub Dark"
		};
		const codeBackgrounds = window.MDViewerConfig?.codeBackgrounds || {
			transparent: "BG: Transparent",
			"soft-light": "BG: Soft Light",
			white: "BG: White",
			"vscode-dark": "BG: VS Code Dark",
			"github-dark": "BG: GitHub Dark"
		};

		let codeBlockIdx = 0;
		container.querySelectorAll("pre code").forEach((codeEl) => {
			if (codeEl.closest(".diagram-wrapper")) return;
			const lang = [...codeEl.classList].find((c) => c.startsWith("language-"))?.slice(9)?.toLowerCase();
			const isPlainOrPseudo = !lang || lang === "text" || lang === "plaintext" || lang === "txt" || lang === "pseudocode";
			if (isPlainOrPseudo) {
				this.highlightPseudocode(codeEl);
			} else if (typeof hljs !== "undefined" && hljs.getLanguage(lang)) {
				hljs.highlightElement(codeEl);
			}
			const pre = codeEl.parentElement;
			if (!pre || pre.parentElement?.classList.contains("code-block-wrap")) return;

			const wrap = document.createElement("div");
			wrap.className = "code-block-wrap";
			const blockIdx = String(++codeBlockIdx);
			wrap.dataset.codeIndex = blockIdx;
			wrap.dataset.codeLang = (lang || "CODE").toUpperCase();
			const savedOverride = this.getBlockOverride(blockIdx);
			if (savedOverride?.theme) wrap.dataset.codeTheme = savedOverride.theme;
			if (savedOverride?.bg) wrap.dataset.codeBg = savedOverride.bg;
			pre.parentNode?.insertBefore(wrap, pre);
			wrap.appendChild(pre);

			const cornerActions = document.createElement("div");
			cornerActions.className = "code-corner-actions";

			const btnGear = document.createElement("button");
			btnGear.type = "button";
			btnGear.className = "btn-code-controls";
			btnGear.textContent = "⚙️";
			btnGear.title = "Code Block Controls";
			btnGear.setAttribute("aria-label", "Code Block Controls");

			const btnQuickCopy = document.createElement("button");
			btnQuickCopy.type = "button";
			btnQuickCopy.className = "btn-code-quick-copy";
			btnQuickCopy.textContent = "📋";
			btnQuickCopy.title = "Copy code";
			btnQuickCopy.setAttribute("aria-label", "Copy code");

			cornerActions.append(btnGear, btnQuickCopy);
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
			window.MDVDomUtils.populateSelect(themeSelect, codeThemes, (label) => label, activeTheme);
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
			window.MDVDomUtils.populateSelect(bgSelect, codeBackgrounds, (label) => label, activeBg);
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
			copyBtn.textContent = "📋 Copy";
			copyBtn.title = "Copy code";

			const doCopy = async (targetBtn, defaultLabel) => {
				try {
					await navigator.clipboard.writeText(codeEl.textContent || "");
					targetBtn.textContent = "✅";
				} catch {
					targetBtn.textContent = "❌";
				}
				setTimeout(() => {
					targetBtn.textContent = defaultLabel;
				}, 1500);
			};

			btnQuickCopy.addEventListener("click", () => void doCopy(btnQuickCopy, "📋"));
			copyBtn.addEventListener("click", () => void doCopy(copyBtn, "📋 Copy"));

			const closeBtn = document.createElement("button");
			closeBtn.type = "button";
			closeBtn.className = "btn-code-panel-close";
			closeBtn.textContent = "✕";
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
		const all = window.MDVStorageUtils.getJson(this.overridesStorageKey, {});
		return all?.[window.MDVStorageUtils.getDocKey()]?.[blockIdx] || null;
	}

	saveBlockOverride(blockIdx, prop, val) {
		const all = window.MDVStorageUtils.getJson(this.overridesStorageKey, {});
		const docKey = window.MDVStorageUtils.getDocKey();
		if (!all[docKey]) all[docKey] = {};
		if (!all[docKey][blockIdx]) all[docKey][blockIdx] = {};
		if (val === null) {
			delete all[docKey][blockIdx][prop];
			if (Object.keys(all[docKey][blockIdx]).length === 0) delete all[docKey][blockIdx];
			if (Object.keys(all[docKey]).length === 0) delete all[docKey];
		} else {
			all[docKey][blockIdx][prop] = val;
		}
		window.MDVStorageUtils.setJson(this.overridesStorageKey, all);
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
}
window.CodeBlockEnhancer = CodeBlockEnhancer;
