/**
 * Manages print panel settings, @page rules, per-diagram print controls, and preference persistence (SRP).
 */
class PrintSettingsManager {
	constructor(storageManager) {
		this.storageManager = storageManager;
		this.elements = {};
	}

	setElements(elements) {
		this.elements = elements;
	}

	applySettings(isA4View, onRepaginate, skipSave = false) {
		const {
			docContainer,
			printOrientation,
			printMargin,
			printMarginCustom,
			printColorMode,
			printPageNumbers
		} = this.elements;
		if (!docContainer) return;

		const orientation = printOrientation?.value || "portrait";
		const marginVal =
			printMargin?.value === "custom"
				? `${Math.max(0, Number(printMarginCustom?.value || 15))}mm`
				: printMargin?.value || "15mm";
		const isBW = printColorMode?.value === "bw";
		const showPageNums = Boolean(printPageNumbers?.checked);

		const width = orientation === "landscape" ? "297mm" : "210mm";
		const height = orientation === "landscape" ? "210mm" : "297mm";
		docContainer.style.setProperty("--a4-width", width);
		docContainer.style.setProperty("--a4-height", height);
		docContainer.style.setProperty("--a4-margin", marginVal);

		docContainer.classList.toggle("bw-print", isBW);
		docContainer.classList.toggle("show-page-numbers", showPageNums);

		if (isA4View && typeof onRepaginate === "function") {
			onRepaginate();
		}

		let styleEl = document.getElementById("dynamic-print-style");
		if (!styleEl) {
			styleEl = document.createElement("style");
			styleEl.id = "dynamic-print-style";
			document.head.appendChild(styleEl);
		}
		styleEl.textContent = `@page { size: A4 ${orientation}; margin: 0; }`;
		if (!skipSave) this.savePrefs(isA4View);
	}

	enhanceDiagrams(container, isA4ViewFn, onRepaginate) {
		const prefs = this.storageManager.loadPrintPrefs();
		const rotatedIndices = new Set(prefs.rotatedDiagrams || []);
		const skippedIndices = new Set(prefs.skippedDiagrams || []);

		container.querySelectorAll(".diagram-wrapper").forEach((wrapper, idx) => {
			if (wrapper.querySelector(".btn-diagram-rotate")) return;

			const btnRotate = document.createElement("button");
			btnRotate.type = "button";
			btnRotate.className = "btn-diagram-rotate";
			btnRotate.textContent = "🔄 90°";
			btnRotate.title = "Rotate this diagram 90° for A4 Print";

			if (rotatedIndices.has(idx)) {
				wrapper.classList.add("print-rotate-90");
				btnRotate.classList.add("active");
			}

			btnRotate.addEventListener("click", (e) => {
				e.stopPropagation();
				const isRotated = wrapper.classList.toggle("print-rotate-90");
				btnRotate.classList.toggle("active", isRotated);
				const isA4 = isA4ViewFn();
				this.savePrefs(isA4);
				if (isA4) {
					onRepaginate();
					wrapper._applyFit?.();
					requestAnimationFrame(() => {
						wrapper.scrollIntoView({ behavior: "instant", block: "center" });
					});
				}
				document.dispatchEvent(new CustomEvent("mdviewer:diagram-status-refresh"));
			});

			const btnSkip = document.createElement("button");
			btnSkip.type = "button";
			btnSkip.className = "btn-diagram-skip";
			btnSkip.textContent = "🚫 Skip";
			btnSkip.title = "Exclude this diagram from Print / PDF";

			if (skippedIndices.has(idx)) {
				wrapper.classList.add("print-skip");
				btnSkip.classList.add("active");
			}

			btnSkip.addEventListener("click", (e) => {
				e.stopPropagation();
				const isSkipped = wrapper.classList.toggle("print-skip");
				btnSkip.classList.toggle("active", isSkipped);
				this.savePrefs(isA4ViewFn());
				const parentPage = wrapper.closest(".a4-page");
				if (parentPage) {
					const allSkipped = Array.from(parentPage.children).every((el) => el.classList?.contains("print-skip"));
					parentPage.classList.toggle("a4-page-empty-in-print", allSkipped);
				}
			});

			const btnGroup = wrapper.querySelector(".diagram-toolbar .btn-group");
			if (btnGroup) {
				btnGroup.appendChild(btnRotate);
				btnGroup.appendChild(btnSkip);
			} else {
				wrapper.appendChild(btnRotate);
				wrapper.appendChild(btnSkip);
			}
		});
	}

	savePrefs(isA4View) {
		const rotatedDiagrams = [];
		const skippedDiagrams = [];
		const wrappers = this.elements.docContainer?.querySelectorAll(".diagram-wrapper") || [];
		wrappers.forEach((w, idx) => {
			if (w.classList.contains("print-rotate-90")) rotatedDiagrams.push(idx);
			if (w.classList.contains("print-skip")) skippedDiagrams.push(idx);
		});
		const existing = this.storageManager.loadPrintPrefs();
		this.storageManager.savePrintPrefs({
			isA4View: Boolean(isA4View),
			orientation: this.elements.printOrientation?.value || "portrait",
			margin: this.elements.printMargin?.value || "15mm",
			marginCustom: this.elements.printMarginCustom?.value || "15",
			colorMode: this.elements.printColorMode?.value || "color",
			pageNumbers: Boolean(this.elements.printPageNumbers?.checked),
			rotatedDiagrams: wrappers.length > 0 ? rotatedDiagrams : (existing.rotatedDiagrams || []),
			skippedDiagrams: wrappers.length > 0 ? skippedDiagrams : (existing.skippedDiagrams || [])
		});
	}

	restorePrefs() {
		const prefs = this.storageManager.loadPrintPrefs();
		if (prefs.orientation && this.elements.printOrientation) this.elements.printOrientation.value = prefs.orientation;
		if (prefs.margin && this.elements.printMargin) {
			this.elements.printMargin.value = prefs.margin;
			if (this.elements.printMarginCustom) this.elements.printMarginCustom.hidden = prefs.margin !== "custom";
		}
		if (prefs.marginCustom && this.elements.printMarginCustom) this.elements.printMarginCustom.value = prefs.marginCustom;
		if (prefs.colorMode && this.elements.printColorMode) this.elements.printColorMode.value = prefs.colorMode;
		if (typeof prefs.pageNumbers === "boolean" && this.elements.printPageNumbers) this.elements.printPageNumbers.checked = prefs.pageNumbers;
		return prefs;
	}
}
window.PrintSettingsManager = PrintSettingsManager;
