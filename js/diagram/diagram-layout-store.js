/**
 * Persists diagram layout modes and per-diagram node offsets, plus JSON import/export (SRP).
 */
class DiagramLayoutStore {
	constructor() {
		this.layoutMode = this.loadLayoutMode();
		this.layoutSliderEl = null;
	}

	get layoutsStorageKey() {
		return window.MDViewerConfig?.storage?.diagramLayouts || "mdviewer_diagram_layouts";
	}

	get layoutModeStorageKey() {
		return window.MDViewerConfig?.storage?.diagramLayoutMode || "mdviewer_diagram_layout_mode";
	}

	loadLayoutMode() {
		return window.MDVStorageUtils.getItem(this.layoutModeStorageKey) === "default" ? "default" : "custom";
	}

	initLayoutModeSlider(sliderEl, docContainer) {
		this.layoutSliderEl = sliderEl;
		const updateUI = () => {
			if (!this.layoutSliderEl) return;
			this.layoutSliderEl.dataset.layoutMode = this.layoutMode;
			this.layoutSliderEl.querySelectorAll(".view-mode-btn").forEach((btn) => {
				btn.setAttribute("aria-checked", String(btn.dataset.layoutMode === this.layoutMode));
			});
		};
		updateUI();
		sliderEl?.querySelectorAll(".view-mode-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				const next = btn.dataset.layoutMode === "default" ? "default" : "custom";
				if (next === this.layoutMode) return;
				this.layoutMode = next;
				window.MDVStorageUtils.setItem(this.layoutModeStorageKey, next);
				updateUI();
				docContainer?.querySelectorAll(".diagram-wrapper").forEach((w) => {
					if (typeof w._setDiagramLayoutMode === "function") w._setDiagramLayoutMode(next);
				});
			});
		});
	}

	loadDiagramOffsets(diagramIdx) {
		const all = window.MDVStorageUtils.getJson(this.layoutsStorageKey, {});
		return all?.[window.MDVStorageUtils.getDocKey()]?.[String(diagramIdx)] || {};
	}

	saveDiagramOffsets(diagramIdx, offsets) {
		const all = window.MDVStorageUtils.getJson(this.layoutsStorageKey, {});
		const docKey = window.MDVStorageUtils.getDocKey();
		if (!all[docKey]) all[docKey] = {};
		if (!offsets || Object.keys(offsets).length === 0) {
			delete all[docKey][String(diagramIdx)];
			if (Object.keys(all[docKey]).length === 0) delete all[docKey];
		} else {
			all[docKey][String(diagramIdx)] = offsets;
		}
		window.MDVStorageUtils.setJson(this.layoutsStorageKey, all);
	}

	exportDocumentLayouts(docTitle) {
		try {
			const all = window.MDVStorageUtils.getJson(this.layoutsStorageKey, {});
			const docKey = (docTitle || window.MDVStorageUtils.getDocKey()).trim();
			const layouts = all[docKey] || {};
			const payload = JSON.stringify({ document: docKey, layouts }, null, 2);
			const safeName = docKey.replace(/[^a-z0-9._-]+/gi, "_");
			window.MDVDomUtils.downloadBlob(payload, "application/json", `${safeName}-diagram-layouts.json`);
		} catch {
			// Ignore export errors.
		}
	}

	async importDocumentLayouts(file, docContainer) {
		try {
			const parsed = JSON.parse(await file.text());
			const layouts = parsed?.layouts;
			if (!layouts || typeof layouts !== "object") return;
			const all = window.MDVStorageUtils.getJson(this.layoutsStorageKey, {});
			const docKey = window.MDVStorageUtils.getDocKey();
			all[docKey] = layouts;
			window.MDVStorageUtils.setJson(this.layoutsStorageKey, all);
			docContainer?.querySelectorAll(".diagram-wrapper").forEach((w) => {
				if (typeof w._reloadSavedOffsets === "function") w._reloadSavedOffsets();
			});
		} catch {
			// Ignore invalid layout JSON.
		}
	}
}
window.DiagramLayoutStore = DiagramLayoutStore;
