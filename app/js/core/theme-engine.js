import manifest from "../../themes/manifest.json";
import { MDVStorageUtils } from "./storage-utils.js";

const STORAGE_THEME = "mdviewer_theme";
const STORAGE_MODE = "mdviewer_theme_mode";
const STORAGE_THEME_DOC = "mdviewer_theme_on_doc";

/**
 * 2-Axis Theme Engine: manages Theme Packs (classic, paper, etc.) x Modes (light, dark, auto) (SRP + DRY).
 */
export class ThemeEngine {
	constructor(onResolvedChange) {
		this.manifest = manifest;
		this.themes = Array.isArray(manifest?.themes) ? manifest.themes : [];
		this.onResolvedChange = onResolvedChange;
		this.root = document.documentElement;
		this.mediaQuery = typeof window !== "undefined" && window.matchMedia
			? window.matchMedia("(prefers-color-scheme: dark)")
			: null;
		this.themeId = manifest?.defaultTheme || "classic";
		this.modePref = manifest?.defaultMode || "auto";
	}

	getThemeMeta(id) {
		return this.themes.find((t) => t.id === id) || this.themes[0];
	}

	resolveMode(modePref) {
		if (modePref === "light" || modePref === "dark") return modePref;
		return this.mediaQuery?.matches ? "dark" : "light";
	}

	getMermaidTheme() {
		const meta = this.getThemeMeta(this.themeId);
		const resolved = this.resolveMode(this.modePref);
		return meta?.mermaid?.[resolved] || (resolved === "dark" ? "dark" : "default");
	}

	init({ popoverWrap, modeSlider }) {
		const savedTheme = MDVStorageUtils.getItem(STORAGE_THEME);
		const savedMode = MDVStorageUtils.getItem(STORAGE_MODE);
		this.themeId = this.themes.some((t) => t.id === savedTheme) ? savedTheme : (this.manifest?.defaultTheme || "classic");
		this.modePref = ["light", "dark", "auto"].includes(savedMode) ? savedMode : (this.manifest?.defaultMode || "auto");
		this.themeOnDoc = MDVStorageUtils.getItem(STORAGE_THEME_DOC) === "true";

		this.popoverWrap = popoverWrap;
		this.modeSlider = modeSlider;

		this.buildThemePopover();
		this.bindModeSlider();
		this.bindDocToggle();

		this.mediaQuery?.addEventListener?.("change", () => {
			if (this.modePref === "auto") {
				this.apply(false);
			}
		});

		this.apply(false);
	}

	buildThemePopover() {
		const wrap = this.popoverWrap;
		if (!wrap) return;
		const toggleBtn = wrap.querySelector("#btn-theme-toggle");
		const dropdown = wrap.querySelector("#theme-dropdown");
		const cardsList = wrap.querySelector("#theme-cards-list") || dropdown;
		if (!toggleBtn || !dropdown || !cardsList) return;

		cardsList.innerHTML = "";
		this.themes.forEach((theme) => {
			const card = document.createElement("button");
			card.type = "button";
			card.className = "theme-card-option";
			card.dataset.themeId = theme.id;
			card.setAttribute("role", "option");
			card.innerHTML = `
				<span class="theme-card-swatches" aria-hidden="true">
					<span style="background:${theme.preview?.light || "#fff"}"></span>
					<span style="background:${theme.preview?.dark || "#111"}"></span>
					<span style="background:${theme.preview?.accent || "#6366f1"}"></span>
				</span>
				<span class="theme-card-info">
					<span class="theme-card-top">
						<strong>${theme.name}</strong>
						<span class="theme-card-badge">${theme.badge || ""}</span>
					</span>
					<span class="theme-card-desc">${theme.description || ""}</span>
				</span>
			`;
			card.addEventListener("click", (e) => {
				e.stopPropagation();
				this.setTheme(theme.id);
				this.closePopover();
			});
			cardsList.appendChild(card);
		});

		toggleBtn.addEventListener("click", (e) => {
			e.stopPropagation();
			const nextOpen = !wrap.classList.contains("open");
			if (nextOpen) {
				document.dispatchEvent(new CustomEvent("mdviewer:close-popovers", { detail: { source: "theme" } }));
			}
			wrap.classList.toggle("open", nextOpen);
			toggleBtn.setAttribute("aria-expanded", String(nextOpen));
			dropdown.setAttribute("aria-hidden", String(!nextOpen));
		});

		document.addEventListener("mdviewer:close-popovers", (e) => {
			if (e.detail?.source !== "theme") this.closePopover();
		});
		document.addEventListener("pointerdown", (e) => {
			if (!wrap.contains(e.target)) this.closePopover();
		});
		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape") this.closePopover();
		});
	}

	closePopover() {
		if (!this.popoverWrap) return;
		this.popoverWrap.classList.remove("open");
		this.popoverWrap.querySelector("#btn-theme-toggle")?.setAttribute("aria-expanded", "false");
		this.popoverWrap.querySelector("#theme-dropdown")?.setAttribute("aria-hidden", "true");
	}

	bindModeSlider() {
		if (!this.modeSlider) return;
		this.modeSlider.querySelectorAll(".view-mode-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				const mode = btn.dataset.themeMode || "auto";
				this.setMode(mode);
			});
		});
	}

	bindDocToggle() {
		const btn = this.popoverWrap?.querySelector("#btn-theme-on-doc");
		if (!btn) return;
		btn.addEventListener("click", (e) => {
			e.stopPropagation();
			this.themeOnDoc = !this.themeOnDoc;
			MDVStorageUtils.setItem(STORAGE_THEME_DOC, this.themeOnDoc ? "true" : "false");
			this.apply(false);
		});
	}

	setTheme(themeId) {
		if (!this.themes.some((t) => t.id === themeId)) return;
		this.themeId = themeId;
		MDVStorageUtils.setItem(STORAGE_THEME, themeId);
		this.apply(true);
	}

	setMode(modePref) {
		if (!["light", "dark", "auto"].includes(modePref)) return;
		this.modePref = modePref;
		MDVStorageUtils.setItem(STORAGE_MODE, modePref);
		this.apply(true);
	}

	apply(notify = true) {
		const resolvedMode = this.resolveMode(this.modePref);
		this.root.dataset.theme = this.themeId;
		this.root.dataset.mode = resolvedMode;
		this.root.dataset.modePref = this.modePref;
		this.root.dataset.themeDoc = this.themeOnDoc ? "true" : "false";

		const docBtn = this.popoverWrap?.querySelector("#btn-theme-on-doc");
		if (docBtn) {
			docBtn.classList.toggle("active", this.themeOnDoc);
			docBtn.setAttribute("aria-pressed", String(this.themeOnDoc));
		}

		const meta = this.getThemeMeta(this.themeId);
		const labelEl = this.popoverWrap?.querySelector("#theme-current-label");
		const swatchEl = this.popoverWrap?.querySelector("#theme-current-accent");
		const modeIconEl = this.popoverWrap?.querySelector("#theme-current-mode-icon");
		const modeLabelEl = this.popoverWrap?.querySelector("#theme-current-mode-label");
		if (labelEl) labelEl.textContent = meta?.name || this.themeId;
		if (swatchEl && meta?.preview?.accent) swatchEl.style.background = meta.preview.accent;
		if (modeIconEl) {
			const iconName = this.modePref === "light" ? "sun" : this.modePref === "dark" ? "moon" : "sparkles";
			modeIconEl.className = `mdv-icon mdv-icon--${iconName}`;
		}
		if (modeLabelEl) {
			modeLabelEl.textContent = this.modePref === "light" ? "Light" : this.modePref === "dark" ? "Dark" : "Auto";
		}

		this.popoverWrap?.querySelectorAll(".theme-card-option").forEach((card) => {
			const active = card.dataset.themeId === this.themeId;
			card.classList.toggle("active", active);
			card.setAttribute("aria-selected", String(active));
		});

		if (this.modeSlider) {
			this.modeSlider.dataset.themeMode = this.modePref;
			this.modeSlider.querySelectorAll(".view-mode-btn").forEach((btn) => {
				btn.setAttribute("aria-checked", String(btn.dataset.themeMode === this.modePref));
			});
		}

		if (notify) {
			this.onResolvedChange?.(this.getMermaidTheme(), { theme: this.themeId, mode: resolvedMode });
		}
	}
}
