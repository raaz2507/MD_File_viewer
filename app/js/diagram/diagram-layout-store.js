import { MDViewerConfig } from "../config.js";
import { MDVStorageUtils } from "../core/storage-utils.js";
import { MDVDomUtils } from "../core/dom-utils.js";

/**
 * Persists diagram layout modes and per-diagram node offsets, plus JSON import/export (SRP).
 */
export class DiagramLayoutStore {
	constructor() {
		this.layoutMode = this.loadLayoutMode();
		this.layoutSliderEl = null;
	}

	get layoutsStorageKey() {
		return MDViewerConfig?.storage?.diagramLayouts || "mdviewer_diagram_layouts";
	}

	get layoutModeStorageKey() {
		return MDViewerConfig?.storage?.diagramLayoutMode || "mdviewer_diagram_layout_mode";
	}

	loadLayoutMode() {
		return MDVStorageUtils.getItem(this.layoutModeStorageKey) === "default" ? "default" : "custom";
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
				MDVStorageUtils.setItem(this.layoutModeStorageKey, next);
				updateUI();
				docContainer?.querySelectorAll(".diagram-wrapper").forEach((w) => {
					if (typeof w._setDiagramLayoutMode === "function") w._setDiagramLayoutMode(next);
				});
			});
		});
	}

	loadDiagramOffsets(diagramIdx) {
		const all = MDVStorageUtils.getJson(this.layoutsStorageKey, {});
		return all?.[MDVStorageUtils.getDocKey()]?.[String(diagramIdx)] || {};
	}

	saveDiagramOffsets(diagramIdx, offsets) {
		const all = MDVStorageUtils.getJson(this.layoutsStorageKey, {});
		const docKey = MDVStorageUtils.getDocKey();
		if (!all[docKey]) all[docKey] = {};
		if (!offsets || Object.keys(offsets).length === 0) {
			delete all[docKey][String(diagramIdx)];
			if (Object.keys(all[docKey]).length === 0) delete all[docKey];
		} else {
			all[docKey][String(diagramIdx)] = offsets;
		}
		MDVStorageUtils.setJson(this.layoutsStorageKey, all);
	}

	exportDocumentLayouts(docTitle) {
		try {
			const all = MDVStorageUtils.getJson(this.layoutsStorageKey, {});
			const docKey = (docTitle || MDVStorageUtils.getDocKey()).trim();
			const layouts = all[docKey] || {};
			const payload = JSON.stringify({ document: docKey, layouts }, null, 2);
			const safeName = docKey.replace(/[^a-z0-9._-]+/gi, "_");
			MDVDomUtils.downloadBlob(payload, "application/json", `${safeName}-diagram-layouts.json`);
		} catch {
			// Ignore export errors.
		}
	}

	async importDocumentLayouts(file, docContainer) {
		try {
			const parsed = JSON.parse(await file.text());
			const layouts = parsed?.layouts;
			if (!layouts || typeof layouts !== "object") return;
			const all = MDVStorageUtils.getJson(this.layoutsStorageKey, {});
			const docKey = MDVStorageUtils.getDocKey();
			all[docKey] = layouts;
			MDVStorageUtils.setJson(this.layoutsStorageKey, all);
			docContainer?.querySelectorAll(".diagram-wrapper").forEach((w) => {
				if (typeof w._reloadSavedOffsets === "function") w._reloadSavedOffsets();
			});
		} catch {
			// Ignore invalid layout JSON.
		}
	}

	get overridesStorageKey() {
		return MDViewerConfig?.storage?.diagramOverrides || "mdv_mermaid_diagram_overrides";
	}

	loadAllOverridesForDoc() {
		const all = MDVStorageUtils.getJson(this.overridesStorageKey, {});
		return all?.[MDVStorageUtils.getDocKey()] || {};
	}

	getDiagramOverride(diagramIdx) {
		if (diagramIdx === undefined || diagramIdx === null) return null;
		const docOverrides = this.loadAllOverridesForDoc();
		const entry = docOverrides[String(diagramIdx)];
		return entry && typeof entry === "object" && Object.keys(entry).length > 0 ? entry : null;
	}

	saveDiagramOverride(diagramIdx, override) {
		if (diagramIdx === undefined || diagramIdx === null) return;
		const all = MDVStorageUtils.getJson(this.overridesStorageKey, {});
		const docKey = MDVStorageUtils.getDocKey();
		if (!all[docKey]) all[docKey] = {};
		if (!override || Object.keys(override).length === 0) {
			delete all[docKey][String(diagramIdx)];
			if (Object.keys(all[docKey]).length === 0) delete all[docKey];
		} else {
			all[docKey][String(diagramIdx)] = override;
		}
		MDVStorageUtils.setJson(this.overridesStorageKey, all);
	}

	clearDiagramOverride(diagramIdx) {
		this.saveDiagramOverride(diagramIdx, null);
	}

	clearAllDiagramOverrides() {
		const all = MDVStorageUtils.getJson(this.overridesStorageKey, {});
		const docKey = MDVStorageUtils.getDocKey();
		if (all[docKey]) {
			delete all[docKey];
			MDVStorageUtils.setJson(this.overridesStorageKey, all);
		}
	}

	getOverrideCount() {
		return Object.keys(this.loadAllOverridesForDoc()).length;
	}
}
