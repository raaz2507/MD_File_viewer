/**
 * Manages theme, font family, and font size state (SRP).
 */
class ThemePreferenceManager {
	constructor(config, onThemeChange) {
		this.config = config;
		this.onThemeChange = onThemeChange;
		this.fontSizePct = config.fontSize.defaultPct;
		this.root = document.documentElement;
		this.themeKeys = Object.keys(config.themes);
	}

	init(elements) {
		this.elements = elements;
		const savedTheme = this.getStored(this.config.storage?.theme) ?? this.config.defaultTheme;
		const savedFamily = this.getStored(this.config.storage?.fontFamily) ?? this.config.defaultFontFamily;
		const rawSizePct = this.getStored(this.config.storage?.fontSizePct);
		const parsedPct = rawSizePct !== null ? Number(rawSizePct) : NaN;
		const initialSizePct = Number.isFinite(parsedPct) ? parsedPct : this.config.fontSize.defaultPct;

		this.buildThemeSlider(elements.themeSlider, savedTheme);
		this.populateSelect(elements.selectFontFamily, this.config.fontFamilies, (v) => v, savedFamily);
		this.initFontSizePopover(elements);

		this.applyTheme(savedTheme, false);
		this.applyFontFamily(savedFamily);
		this.applyFontSizePct(initialSizePct);

		elements.selectFontFamily?.addEventListener("change", (e) => this.applyFontFamily(e.target.value));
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
			btn.textContent = theme.short ?? theme.label;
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
			setOpen(!fontSizeDropdown?.classList.contains("open"));
		});

		btnFontReset?.addEventListener("click", () => this.applyFontSizePct(defaultPct));

		document.addEventListener("click", (e) => {
			if (fontSizePopoverWrap && !fontSizePopoverWrap.contains(e.target)) {
				setOpen(false);
			}
		});
		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape") setOpen(false);
		});
	}

	getStored(key) {
		if (!key) return null;
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	}

	setStored(key, value) {
		if (!key) return;
		try {
			localStorage.setItem(key, String(value));
		} catch {
			// Ignore storage quota or security restrictions.
		}
	}

	populateSelect(selectEl, map, getLabel, selectedKey) {
		selectEl.innerHTML = "";
		for (const [key, val] of Object.entries(map)) {
			const opt = document.createElement("option");
			opt.value = key;
			opt.textContent = getLabel(val);
			if (key === selectedKey) opt.selected = true;
			selectEl.appendChild(opt);
		}
	}

	applyTheme(themeKey, notify = true) {
		const theme = this.config.themes[themeKey] ? themeKey : this.config.defaultTheme;
		this.root.dataset.theme = theme;
		const idx = Math.max(0, this.themeKeys.indexOf(theme));
		if (this.themeThumb) {
			this.themeThumb.style.transform = `translateX(${idx * 100}%)`;
		}
		this.elements?.themeSlider?.querySelectorAll(".theme-slider-btn").forEach((btn) => {
			btn.setAttribute("aria-checked", String(btn.dataset.theme === theme));
		});
		this.setStored(this.config.storage?.theme, theme);
		if (notify && typeof this.onThemeChange === "function") {
			this.onThemeChange(this.getMermaidTheme(theme));
		}
	}

	getMermaidTheme(themeKey = this.root.dataset.theme) {
		return this.config.themes[themeKey]?.mermaidTheme ?? "dark";
	}

	applyFontFamily(familyKey) {
		const family = this.config.fontFamilies[familyKey] ? familyKey : this.config.defaultFontFamily;
		this.root.dataset.fontFamily = family;
		if (this.elements?.selectFontFamily) this.elements.selectFontFamily.value = family;
		this.setStored(this.config.storage?.fontFamily, family);
	}

	applyFontSizePct(pct) {
		const { minPct, maxPct, basePx } = this.config.fontSize;
		this.fontSizePct = Math.max(minPct, Math.min(maxPct, Math.round(pct)));
		const px = ((basePx * this.fontSizePct) / 100).toFixed(2);
		this.root.style.setProperty("--doc-font-size", `${px}px`);
		if (this.elements?.fontSizeLabel) this.elements.fontSizeLabel.textContent = `${this.fontSizePct}%`;
		if (this.elements?.fontSizeSlider) this.elements.fontSizeSlider.value = String(this.fontSizePct);
		this.setStored(this.config.storage?.fontSizePct, this.fontSizePct);
	}
}
window.ThemePreferenceManager = ThemePreferenceManager;
