import { MDVDomUtils } from "./dom-utils.js";
import { I18n } from "./i18n.js";

const GATING_RULES = Object.freeze([
	{
		selector: '#workspace-mode-slider .view-mode-btn:not([data-workspace-mode="view"])',
		disableOn: ["pdf"],
		reasonKey: "gating.splitEditPdf"
	},
	{
		selector: "#btn-save-doc",
		disableOn: ["pdf"],
		reasonKey: "gating.savePdf"
	},
	{
		selector: "#btn-toggle-editor",
		disableOn: ["pdf"],
		reasonKey: "gating.editorPdf"
	},
	{
		selector: "#btn-toggle-status",
		disableOn: ["pdf", "code", "text"],
		reasonKey: "gating.diagramStatus"
	},
	{
		selector: "#btn-toggle-print",
		disableOn: ["pdf"],
		reasonKey: "gating.printPdf"
	},
	{
		selector: "#controls-panel .toolbar-fieldset--text",
		disableOn: ["pdf"],
		reasonKey: "gating.textPdf"
	},
	{
		selector: "#controls-panel .toolbar-fieldset--code",
		disableOn: ["pdf"],
		reasonKey: "gating.codePdf"
	},
	{
		selector: "#controls-panel .toolbar-fieldset--doc",
		disableOn: ["pdf", "code", "text"],
		reasonKey: "gating.docLayout"
	},
	{
		selector: "#controls-panel .toolbar-fieldset--diagrams",
		disableOn: ["pdf", "code", "text"],
		reasonKey: "gating.diagrams"
	},
	{
		selector: "#controls-panel .toolbar-fieldset--page",
		disableOn: ["pdf"],
		reasonKey: "gating.pageViewPdf"
	},
	{
		selector: "#text-align-group",
		disableOn: ["pdf", "code", "text"],
		reasonKey: "gating.textAlign"
	},
	{
		selector: "#btn-soft-breaks",
		disableOn: ["pdf", "code", "text"],
		reasonKey: "gating.softBreaks"
	}
]);

let toastBound = false;
let lastDocType = "markdown";

/**
 * Applies table-driven format gating to controls and shows a localized reason toast on disabled clicks (SRP + DRY).
 */
export const FormatGatingController = Object.freeze({
	bindDisabledClickToast() {
		if (toastBound) return;
		toastBound = true;
		document.addEventListener(
			"click",
			(e) => {
				const target = e.target.closest?.(".is-format-disabled");
				if (!target) return;
				e.preventDefault();
				e.stopImmediatePropagation();
				const reasonKey = target.dataset.disabledReasonKey || "gating.fallback";
				MDVDomUtils.showToast(I18n.t(reasonKey));
			},
			true
		);
		document.addEventListener("mdviewer:language-change", () => {
			this.apply(lastDocType);
		});
	},

	apply(docType) {
		lastDocType = docType || "markdown";
		GATING_RULES.forEach(({ selector, disableOn, reasonKey }) => {
			const disabled = disableOn.includes(lastDocType);
			const reason = I18n.t(reasonKey);
			document.querySelectorAll(selector).forEach((el) => {
				el.classList.toggle("is-format-disabled", disabled);
				if (disabled) {
					el.setAttribute("aria-disabled", "true");
					el.dataset.disabledReasonKey = reasonKey;
					el.title = reason;
				} else {
					el.removeAttribute("aria-disabled");
					delete el.dataset.disabledReasonKey;
				}
			});
		});
	}
});
