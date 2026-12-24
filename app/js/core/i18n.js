import { MDVStorageUtils } from "./storage-utils.js";

const STORAGE_KEY = "mdviewer_lang";

const LANGUAGE_LABELS = Object.freeze({
	en: "English",
	hi: "हिन्दी"
});

const rawModules = import.meta.glob("../i18n/*/*.json", { eager: true, import: "default" });
const LOCALES = {};

for (const [path, data] of Object.entries(rawModules)) {
	const match = path.match(/\/i18n\/([^/]+)\/([^/]+)\.json$/);
	if (!match) continue;
	const [, lang, category] = match;
	if (!LOCALES[lang]) {
		LOCALES[lang] = { label: LANGUAGE_LABELS[lang] || lang.toUpperCase(), messages: {} };
	}
	LOCALES[lang].messages[category] = data;
}

let currentLang = "en";

function resolveKey(messages, key) {
	if (!messages || !key) return undefined;
	return key.split(".").reduce((acc, part) => (acc && typeof acc === "object" ? acc[part] : undefined), messages);
}

function interpolate(str, params) {
	if (typeof str !== "string" || !params) return str;
	return str.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
}

/**
 * Lightweight offline i18n engine with auto-discovered category-based JSON bundles (SRP + DRY).
 */
export const I18n = Object.freeze({
	getAvailableLanguages() {
		return Object.entries(LOCALES).map(([code, { label }]) => ({ code, label }));
	},

	getLanguage() {
		return currentLang;
	},

	init(containerEl) {
		const saved = MDVStorageUtils.getItem(STORAGE_KEY);
		currentLang = saved && LOCALES[saved] ? saved : "en";
		document.documentElement.lang = currentLang;

		if (containerEl) {
			const toggleBtn = containerEl.querySelector("#btn-lang-toggle");
			const labelEl = containerEl.querySelector("#lang-current-label");
			const dropdown = containerEl.querySelector("#lang-dropdown");

			const syncUi = () => {
				if (labelEl) labelEl.textContent = LOCALES[currentLang]?.label || currentLang;
				if (!dropdown) return;
				dropdown.querySelectorAll(".lang-option-btn").forEach((btn) => {
					const active = btn.dataset.lang === currentLang;
					btn.classList.toggle("active", active);
					btn.setAttribute("aria-selected", String(active));
				});
			};

			const closeMenu = () => {
				containerEl.classList.remove("open");
				toggleBtn?.setAttribute("aria-expanded", "false");
				dropdown?.setAttribute("aria-hidden", "true");
			};

			if (dropdown) {
				dropdown.innerHTML = "";
				this.getAvailableLanguages().forEach(({ code, label }) => {
					const btn = document.createElement("button");
					btn.type = "button";
					btn.className = "lang-option-btn";
					btn.dataset.lang = code;
					btn.setAttribute("role", "option");
					btn.innerHTML = `<span class="lang-option-text">${label}</span><span class="lang-option-check mdv-icon mdv-icon--check" aria-hidden="true"></span>`;
					btn.addEventListener("click", (e) => {
						e.stopPropagation();
						this.setLanguage(code);
						syncUi();
						closeMenu();
					});
					dropdown.appendChild(btn);
				});
			}

			toggleBtn?.addEventListener("click", (e) => {
				e.stopPropagation();
				const nextOpen = !containerEl.classList.contains("open");
				if (nextOpen) {
					document.dispatchEvent(new CustomEvent("mdviewer:close-popovers", { detail: { source: "lang" } }));
				}
				containerEl.classList.toggle("open", nextOpen);
				toggleBtn.setAttribute("aria-expanded", String(nextOpen));
				dropdown?.setAttribute("aria-hidden", String(!nextOpen));
			});

			document.addEventListener("mdviewer:close-popovers", (e) => {
				if (e.detail?.source !== "lang") closeMenu();
			});
			document.addEventListener("pointerdown", (e) => {
				if (!containerEl.contains(e.target)) closeMenu();
			});
			document.addEventListener("keydown", (e) => {
				if (e.key === "Escape") closeMenu();
			});

			syncUi();
		}

		this.applyToDom(document);
	},

	setLanguage(lang) {
		const next = LOCALES[lang] ? lang : "en";
		currentLang = next;
		MDVStorageUtils.setItem(STORAGE_KEY, next);
		document.documentElement.lang = next;
		this.applyToDom(document);
		document.dispatchEvent(new CustomEvent("mdviewer:language-change", { detail: { lang: next } }));
	},

	t(key, params) {
		const active = LOCALES[currentLang]?.messages;
		const fallback = LOCALES.en?.messages;
		const raw = resolveKey(active, key) ?? resolveKey(fallback, key);
		if (typeof raw !== "string") return key;
		return interpolate(raw, params);
	},

	applyToDom(root = document) {
		root.querySelectorAll("[data-i18n]").forEach((el) => {
			const val = this.t(el.dataset.i18n);
			if (val) el.textContent = val;
		});
		root.querySelectorAll("[data-i18n-title]").forEach((el) => {
			const val = this.t(el.dataset.i18nTitle);
			if (val) el.title = val;
		});
		root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
			const val = this.t(el.dataset.i18nPlaceholder);
			if (val) el.placeholder = val;
		});
		root.querySelectorAll("[data-i18n-aria-label]").forEach((el) => {
			const val = this.t(el.dataset.i18nAriaLabel);
			if (val) el.setAttribute("aria-label", val);
		});
	}
});
