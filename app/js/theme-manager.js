import { MDVStorageUtils } from "./core/storage-utils.js";
import { MDVDomUtils } from "./core/dom-utils.js";
import { ThemeEngine } from "./core/theme-engine.js";

/**
 * Manages theme, font family, and font size state (SRP).
 */
export class ThemePreferenceManager {
	constructor(config, onThemeChange) {
		this.config = config;
		this.onThemeChange = onThemeChange;
		this.fontSizePct = config.fontSize.defaultPct;
		this.root = document.documentElement;
		this.engine = new ThemeEngine((mermaidTheme) => {
			if (typeof this.onThemeChange === "function") {
				this.onThemeChange(mermaidTheme);
			}
		});
	}

	init(elements) {
		this.elements = elements;
		const savedFamily = MDVStorageUtils.getItem(this.config.storage?.fontFamily) ?? this.config.defaultFontFamily;
		const savedAlign = MDVStorageUtils.getItem(this.config.storage?.textAlign) ?? this.config.defaultTextAlign ?? "left";
		const savedColorMode = MDVStorageUtils.getItem(this.config.storage?.colorMode) ?? this.config.defaultColorMode ?? "color";
		const savedCodeTheme = MDVStorageUtils.getItem(this.config.storage?.codeTheme) ?? this.config.defaultCodeTheme ?? "vscode-light";
		const savedCodeBg = MDVStorageUtils.getItem(this.config.storage?.codeBg) ?? this.config.defaultCodeBg ?? "transparent";
		const rawSizePct = MDVStorageUtils.getItem(this.config.storage?.fontSizePct);
		const parsedPct = rawSizePct !== null ? Number(rawSizePct) : NaN;
		const initialSizePct = Number.isFinite(parsedPct) ? parsedPct : this.config.fontSize.defaultPct;

		this.engine.init({
			popoverWrap: elements.themePopoverWrap,
			modeSlider: elements.themeModeSlider
		});
		MDVDomUtils.populateSelect(elements.selectFontFamily, this.config.fontFamilies, (v) => v, savedFamily);
		if (elements.selectCodeTheme && this.config.codeThemes) {
			MDVDomUtils.populateSelect(elements.selectCodeTheme, this.config.codeThemes, (v) => v, savedCodeTheme);
		}
		if (elements.selectCodeBg && this.config.codeBackgrounds) {
			MDVDomUtils.populateSelect(elements.selectCodeBg, this.config.codeBackgrounds, (v) => v, savedCodeBg);
		}
		this.initFontSizePopover(elements);

		this.applyFontFamily(savedFamily);
		this.applyFontSizePct(initialSizePct);
		this.applyTextAlign(savedAlign);
		this.applyColorMode(savedColorMode);
		this.applyCodeTheme(savedCodeTheme);
		this.applyCodeBg(savedCodeBg);
		const savedLineNums = MDVStorageUtils.getItem("mdviewer_code_line_numbers") !== "false";
		this.applyCodeLineNumbers(savedLineNums);
		const savedCodeWrap = MDVStorageUtils.getItem("mdviewer_code_wrap") === "true";
		this.applyCodeWrap(savedCodeWrap);
		const savedLineStart = MDVStorageUtils.getItem("mdviewer_line_num_start") ?? "1";
		const savedLineFormat = MDVStorageUtils.getItem("mdviewer_line_num_format") ?? "normal";
		this.applyLineNumConfig(savedLineStart, savedLineFormat, false);
		const savedLineColor = MDVStorageUtils.getItem("mdviewer_line_num_color") || "";
		this.applyLineNumColor(savedLineColor);
		const savedZebra = MDVStorageUtils.getItem("mdviewer_code_zebra") === "true";
		const savedZebraColor = MDVStorageUtils.getItem("mdviewer_code_zebra_color") || "";
		this.applyCodeZebra(savedZebra, savedZebraColor);
		const savedTabSize = MDVStorageUtils.getItem("mdviewer_code_tab_size") || "4";
		this.applyTabSize(savedTabSize);
		const savedSoftBreaks = MDVStorageUtils.getItem("mdviewer_soft_breaks") === "true";
		this.applySoftBreaks(savedSoftBreaks, false);

		elements.selectFontFamily?.addEventListener("change", (e) => this.applyFontFamily(e.target.value));
		elements.selectCodeTheme?.addEventListener("change", (e) => {
			if (e.target.value === "__mixed__") return;
			void this.handleGlobalCodeChange("theme", e.target.value);
		});
		elements.selectCodeBg?.addEventListener("change", (e) => {
			if (e.target.value === "__mixed__") return;
			void this.handleGlobalCodeChange("bg", e.target.value);
		});
		document.addEventListener("mdviewer:code-override-change", () => this.syncCodeMixedState());
		elements.textAlignGroup?.querySelectorAll(".align-btn").forEach((btn) => {
			btn.addEventListener("click", () => this.applyTextAlign(btn.dataset.align));
		});
		elements.colorModeSlider?.querySelectorAll(".view-mode-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				this.applyColorMode(btn.dataset.colorMode || "color");
			});
		});
		elements.btnCodeLineNumbers?.addEventListener("click", () => {
			const current = this.root.dataset.codeLineNumbers !== "false";
			this.applyCodeLineNumbers(!current);
		});
		elements.btnCodeWrap?.addEventListener("click", () => {
			const current = this.root.dataset.codeWrap === "true";
			this.applyCodeWrap(!current);
		});
		elements.inputLineNumStart?.addEventListener("input", (e) => {
			this.applyLineNumConfig(e.target.value, this.root.dataset.lineNumFormat || "normal", true);
		});
		elements.selectLineNumFormat?.addEventListener("change", (e) => {
			this.applyLineNumConfig(this.root.dataset.lineNumStart ?? "1", e.target.value, true);
		});
		elements.inputLineNumColor?.addEventListener("input", (e) => {
			this.applyLineNumColor(e.target.value);
		});
		elements.btnResetLineNumColor?.addEventListener("click", () => {
			this.applyLineNumColor("");
		});
		elements.btnCodeZebra?.addEventListener("click", () => {
			const current = this.root.dataset.codeZebra === "true";
			this.applyCodeZebra(!current, MDVStorageUtils.getItem("mdviewer_code_zebra_color") || "");
		});
		elements.inputCodeZebraColor?.addEventListener("input", (e) => {
			this.applyCodeZebra(true, e.target.value);
		});
		elements.btnResetCodeZebra?.addEventListener("click", () => {
			this.applyCodeZebra(this.root.dataset.codeZebra === "true", "");
		});
		elements.tabSizeSlider?.querySelectorAll(".view-mode-btn").forEach((btn) => {
			btn.addEventListener("click", () => this.applyTabSize(btn.dataset.tabSize || "4"));
		});
		elements.btnSoftBreaks?.addEventListener("click", () => {
			const current = this.root.dataset.softBreaks === "true";
			this.applySoftBreaks(!current, true);
		});
	}

	applyTabSize(sizeKey) {
		const size = String(sizeKey) === "2" ? "2" : "4";
		this.root.style.setProperty("--code-tab-size", size);
		MDVStorageUtils.setItem("mdviewer_code_tab_size", size);
		const slider = this.elements?.tabSizeSlider;
		if (slider) {
			slider.dataset.tabSize = size;
			slider.querySelectorAll(".view-mode-btn").forEach((btn) => {
				btn.setAttribute("aria-checked", String(btn.dataset.tabSize === size));
			});
		}
		document.dispatchEvent(new CustomEvent("mdviewer:tab-size-change", { detail: { tabSize: Number(size) } }));
	}

	syncSwitchControl(btn, datasetKey, storageKey, enabled) {
		const val = Boolean(enabled);
		this.root.dataset[datasetKey] = val ? "true" : "false";
		MDVStorageUtils.setItem(storageKey, val ? "true" : "false");
		if (btn) {
			btn.classList.toggle("active", val);
			btn.setAttribute("aria-pressed", String(val));
		}
		return val;
	}

	applySoftBreaks(enabled, notify = false) {
		this.syncSwitchControl(this.elements?.btnSoftBreaks, "softBreaks", "mdviewer_soft_breaks", enabled);
		if (notify) {
			document.dispatchEvent(new CustomEvent("mdviewer:marked-option-change"));
		}
	}

	applyCodeLineNumbers(show) {
		this.syncSwitchControl(this.elements?.btnCodeLineNumbers, "codeLineNumbers", "mdviewer_code_line_numbers", show);
	}

	applyCodeWrap(enabled) {
		this.syncSwitchControl(this.elements?.btnCodeWrap, "codeWrap", "mdviewer_code_wrap", enabled);
	}

	applyLineNumConfig(startVal, formatVal, notify = true) {
		const startNum = Math.max(0, Math.floor(Number(startVal) || 0));
		const fmt = ["normal", "pad3", "auto"].includes(formatVal) ? formatVal : "normal";
		this.root.dataset.lineNumStart = String(startNum);
		this.root.dataset.lineNumFormat = fmt;
		MDVStorageUtils.setItem("mdviewer_line_num_start", String(startNum));
		MDVStorageUtils.setItem("mdviewer_line_num_format", fmt);
		if (this.elements?.inputLineNumStart) this.elements.inputLineNumStart.value = String(startNum);
		if (this.elements?.selectLineNumFormat) this.elements.selectLineNumFormat.value = fmt;
		if (notify) document.dispatchEvent(new CustomEvent("mdviewer:line-num-format-change"));
	}

	applyLineNumColor(hexColor) {
		const color = typeof hexColor === "string" && /^#[0-9a-f]{6}$/i.test(hexColor) ? hexColor : "";
		if (color) {
			this.root.style.setProperty("--code-line-num-color", color);
			MDVStorageUtils.setItem("mdviewer_line_num_color", color);
			if (this.elements?.inputLineNumColor) this.elements.inputLineNumColor.value = color;
		} else {
			this.root.style.removeProperty("--code-line-num-color");
			MDVStorageUtils.removeItem?.("mdviewer_line_num_color");
			try { localStorage.removeItem("mdviewer_line_num_color"); } catch {}
			if (this.elements?.inputLineNumColor) this.elements.inputLineNumColor.value = "#94a3b8";
		}
	}

	applyCodeZebra(enabled, hexColor) {
		this.syncSwitchControl(this.elements?.btnCodeZebra, "codeZebra", "mdviewer_code_zebra", enabled);
		const color = typeof hexColor === "string" && /^#[0-9a-f]{6}$/i.test(hexColor) ? hexColor : "";
		if (color) {
			const r = parseInt(color.slice(1, 3), 16);
			const g = parseInt(color.slice(3, 5), 16);
			const b = parseInt(color.slice(5, 7), 16);
			this.root.style.setProperty("--code-zebra-bg", `rgba(${r}, ${g}, ${b}, 0.14)`);
			MDVStorageUtils.setItem("mdviewer_code_zebra_color", color);
			if (this.elements?.inputCodeZebraColor) this.elements.inputCodeZebraColor.value = color;
		} else {
			this.root.style.removeProperty("--code-zebra-bg");
			try { localStorage.removeItem("mdviewer_code_zebra_color"); } catch {}
			if (this.elements?.inputCodeZebraColor) this.elements.inputCodeZebraColor.value = "#6366f1";
		}
	}

	buildThemeSlider(container, selectedKey) {
		if (!container) return;
		container.innerHTML = "";
		container.style.setProperty("--theme-count", String(this.themeKeys.length));

		const thumb = document.createElement("span");
		thumb.className = "theme-slider-thumb";
		this.themeThumb = thumb;
		container.appendChild(thumb);

		this.themeKeys.forEach((key) => {
			const theme = this.config.themes[key];
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "theme-slider-btn";
			btn.dataset.theme = key;
			btn.title = theme.label;
			if (theme.icon) {
				btn.innerHTML = `<span class="mdv-icon mdv-icon--${theme.icon}" aria-hidden="true"></span>`;
			} else {
				btn.textContent = theme.short ?? theme.label;
			}
			btn.setAttribute("role", "radio");
			btn.setAttribute("aria-checked", String(key === selectedKey));
			btn.addEventListener("click", () => this.applyTheme(key, true));
			container.appendChild(btn);
		});
	}

	initFontSizePopover(elements) {
		const { btnFontSizeToggle, fontSizeDropdown, fontSizeSlider, btnFontReset, fontSizePopoverWrap } = elements;
		const { minPct, maxPct, step, defaultPct } = this.config.fontSize;

		if (fontSizeSlider) {
			fontSizeSlider.min = String(minPct);
			fontSizeSlider.max = String(maxPct);
			fontSizeSlider.step = String(step);
			fontSizeSlider.addEventListener("input", (e) => this.applyFontSizePct(Number(e.target.value)));
		}

		const setOpen = (open) => {
			fontSizeDropdown?.classList.toggle("open", open);
			fontSizeDropdown?.setAttribute("aria-hidden", String(!open));
		};

		btnFontSizeToggle?.addEventListener("click", (e) => {
			e.stopPropagation();
			const nextOpen = !fontSizeDropdown?.classList.contains("open");
			if (nextOpen) {
				document.dispatchEvent(new CustomEvent("mdviewer:close-popovers", { detail: { source: "fontsize" } }));
			}
			setOpen(nextOpen);
		});

		btnFontReset?.addEventListener("click", () => this.applyFontSizePct(defaultPct));

		document.addEventListener("mdviewer:close-popovers", (e) => {
			if (e.detail?.source !== "fontsize") setOpen(false);
		});
		document.addEventListener("pointerdown", (e) => {
			if (fontSizePopoverWrap && !fontSizePopoverWrap.contains(e.target)) {
				setOpen(false);
			}
		});
		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape") setOpen(false);
		});
	}

	applyTheme(themeKey, notify = true) {
		this.engine.setTheme(themeKey);
		if (!notify) return;
	}

	getMermaidTheme() {
		return this.engine.getMermaidTheme();
	}

	applyFontFamily(familyKey) {
		const family = this.config.fontFamilies[familyKey] ? familyKey : this.config.defaultFontFamily;
		this.root.dataset.fontFamily = family;
		if (this.elements?.selectFontFamily) this.elements.selectFontFamily.value = family;
		MDVStorageUtils.setItem(this.config.storage?.fontFamily, family);
		document.dispatchEvent(new CustomEvent("mdviewer:typography-changed"));
	}

	applyFontSizePct(pct) {
		const { minPct, maxPct, basePx } = this.config.fontSize;
		this.fontSizePct = Math.max(minPct, Math.min(maxPct, Math.round(pct)));
		const px = ((basePx * this.fontSizePct) / 100).toFixed(2);
		this.root.style.setProperty("--doc-font-size", `${px}px`);
		if (this.elements?.fontSizeLabel) this.elements.fontSizeLabel.textContent = `${this.fontSizePct}%`;
		if (this.elements?.fontSizeSlider) this.elements.fontSizeSlider.value = String(this.fontSizePct);
		MDVStorageUtils.setItem(this.config.storage?.fontSizePct, this.fontSizePct);
		document.dispatchEvent(new CustomEvent("mdviewer:typography-changed"));
	}

	applyTextAlign(alignKey) {
		const alignments = this.config.textAlignments || { left: "Left", justify: "Justify", center: "Center", right: "Right" };
		const align = alignments[alignKey] ? alignKey : (this.config.defaultTextAlign ?? "left");
		this.root.dataset.textAlign = align;
		this.elements?.textAlignGroup?.querySelectorAll(".align-btn").forEach((btn) => {
			const isActive = btn.dataset.align === align;
			btn.classList.toggle("active", isActive);
			btn.setAttribute("aria-pressed", String(isActive));
		});
		MDVStorageUtils.setItem(this.config.storage?.textAlign, align);
	}

	applyColorMode(modeKey) {
		const mode = modeKey === "bw" ? "bw" : "color";
		this.root.dataset.colorMode = mode;
		const slider = this.elements?.colorModeSlider;
		if (slider) {
			slider.dataset.colorMode = mode;
			slider.querySelectorAll(".view-mode-btn").forEach((btn) => {
				btn.setAttribute("aria-checked", String(btn.dataset.colorMode === mode));
			});
		}
		MDVStorageUtils.setItem(this.config.storage?.colorMode, mode);
	}

	applyCodeTheme(themeKey) {
		const themes = this.config.codeThemes || { "vscode-light": "VS Code Light" };
		const codeTheme = themes[themeKey] ? themeKey : (this.config.defaultCodeTheme ?? "vscode-light");
		this.root.dataset.codeTheme = codeTheme;
		if (this.elements?.selectCodeTheme) this.elements.selectCodeTheme.value = codeTheme;
		MDVStorageUtils.setItem(this.config.storage?.codeTheme, codeTheme);
	}

	applyCodeBg(bgKey) {
		const bgs = this.config.codeBackgrounds || { transparent: "BG: Transparent" };
		const codeBg = bgs[bgKey] ? bgKey : (this.config.defaultCodeBg ?? "transparent");
		this.root.dataset.codeBg = codeBg;
		if (this.elements?.selectCodeBg) {
			this.setMixedOption(this.elements.selectCodeBg, false);
			this.elements.selectCodeBg.value = codeBg;
		}
		MDVStorageUtils.setItem(this.config.storage?.codeBg, codeBg);
	}

	setMixedOption(selectEl, showMixed) {
		if (!selectEl) return;
		const existing = selectEl.querySelector('option[value="__mixed__"]');
		if (showMixed && !existing) {
			const opt = document.createElement("option");
			opt.value = "__mixed__";
			opt.textContent = "— Mixed —";
			selectEl.insertBefore(opt, selectEl.firstChild);
		} else if (!showMixed && existing) {
			existing.remove();
		}
		if (showMixed) selectEl.value = "__mixed__";
	}

	syncCodeMixedState() {
		const blocks = document.querySelectorAll(".doc-container .code-block-wrap");
		let hasMixedTheme = false;
		let hasMixedBg = false;
		const globalTheme = this.root.dataset.codeTheme || this.config.defaultCodeTheme || "vscode-light";
		const globalBg = this.root.dataset.codeBg || this.config.defaultCodeBg || "transparent";

		blocks.forEach((wrap) => {
			if (wrap.dataset.codeTheme && wrap.dataset.codeTheme !== globalTheme) hasMixedTheme = true;
			if (wrap.dataset.codeBg && wrap.dataset.codeBg !== globalBg) hasMixedBg = true;
		});

		if (this.elements?.selectCodeTheme) {
			this.setMixedOption(this.elements.selectCodeTheme, hasMixedTheme);
			if (!hasMixedTheme) this.elements.selectCodeTheme.value = globalTheme;
		}
		if (this.elements?.selectCodeBg) {
			this.setMixedOption(this.elements.selectCodeBg, hasMixedBg);
			if (!hasMixedBg) this.elements.selectCodeBg.value = globalBg;
		}
	}

	async handleGlobalCodeChange(kind, nextVal) {
		const attr = kind === "theme" ? "codeTheme" : "codeBg";
		const labelMap = kind === "theme" ? (this.config.codeThemes || {}) : (this.config.codeBackgrounds || {});
		const selectEl = kind === "theme" ? this.elements?.selectCodeTheme : this.elements?.selectCodeBg;
		const blocks = Array.from(document.querySelectorAll(".doc-container .code-block-wrap"));
		const customized = blocks.filter((wrap) => Boolean(wrap.dataset[attr]));

		if (customized.length > 0) {
			const details = customized.map((wrap) => {
				const idx = wrap.dataset.codeIndex || "?";
				const lang = wrap.dataset.codeLang || "CODE";
				const pageEl = wrap.closest(".a4-page");
				const pageLabel = pageEl?.getAttribute("data-page-number") || "Continuous View";
				const valLabel = labelMap[wrap.dataset[attr]] || wrap.dataset[attr];
				return `${pageLabel} — Code Block #${idx} (${lang}) [${valLabel}]`;
			});
			const confirmed = await MDVDomUtils.showConfirmDialog(
				kind === "theme" ? "Apply Code Syntax Theme Uniformly?" : "Apply Code Background Uniformly?",
				`Applying "${labelMap[nextVal] || nextVal}" globally will remove custom settings on ${customized.length} code block(s):`,
				details
			);
			if (!confirmed) {
				this.syncCodeMixedState();
				return;
			}
			customized.forEach((wrap) => {
				delete wrap.dataset[attr];
			});
			this.clearSavedBlockOverrides(kind);
		}

		if (kind === "theme") {
			this.applyCodeTheme(nextVal);
			if (selectEl) this.setMixedOption(selectEl, false);
		} else {
			this.applyCodeBg(nextVal);
		}
	}

	clearSavedBlockOverrides(kind) {
		const key = this.config.storage?.codeBlockOverrides || "mdviewer_code_block_overrides";
		const all = MDVStorageUtils.getJson(key, {});
		const docKey = MDVStorageUtils.getDocKey();
		const docMap = all[docKey];
		if (!docMap) return;
		Object.keys(docMap).forEach((idx) => {
			delete docMap[idx][kind];
			if (Object.keys(docMap[idx]).length === 0) delete docMap[idx];
		});
		if (Object.keys(docMap).length === 0) delete all[docKey];
		MDVStorageUtils.setJson(key, all);
	}
}
