/**
 * Manages print panel settings, @page rules, per-diagram print controls, and preference persistence (SRP).
 */
export class PrintSettingsManager {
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
		const root = document.documentElement;
		root.style.setProperty("--a4-width", width);
		root.style.setProperty("--a4-height", height);
		root.style.setProperty("--a4-margin", marginVal);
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
		const rotatedNegIndices = new Set(prefs.rotatedDiagramsNeg || []);
		const skippedIndices = new Set(prefs.skippedDiagrams || []);

		container.querySelectorAll(".diagram-wrapper").forEach((wrapper, idx) => {
			if (wrapper.querySelector(".diagram-rotate-group")) return;

			const rotateGroup = document.createElement("div");
			rotateGroup.className = "diagram-rotate-group";
			rotateGroup.setAttribute("role", "group");
			rotateGroup.setAttribute("aria-label", "Rotate Diagram");

			const rotateLabel = document.createElement("span");
			rotateLabel.className = "diagram-rotate-label";
			rotateLabel.textContent = "Rotate";

			const btnLeft = document.createElement("button");
			btnLeft.type = "button";
			btnLeft.className = "btn-diagram-rotate btn-diagram-rotate-left";
			btnLeft.title = "Rotate -90° (Left) for A4 Print";
			btnLeft.setAttribute("aria-label", "Rotate -90 degrees");
			btnLeft.innerHTML = `<span class="rotate-icon" aria-hidden="true"></span><span>-90°</span>`;

			const btnRight = document.createElement("button");
			btnRight.type = "button";
			btnRight.className = "btn-diagram-rotate btn-diagram-rotate-right";
			btnRight.title = "Rotate +90° (Right) for A4 Print";
			btnRight.setAttribute("aria-label", "Rotate +90 degrees");
			btnRight.innerHTML = `<span class="rotate-icon" aria-hidden="true"></span><span>+90°</span>`;

			rotateGroup.append(rotateLabel, btnLeft, btnRight);

			const syncRotateButtons = () => {
				btnLeft.classList.toggle("active", wrapper.classList.contains("print-rotate-neg90"));
				btnRight.classList.toggle("active", wrapper.classList.contains("print-rotate-90"));
			};

			if (rotatedNegIndices.has(idx)) {
				wrapper.classList.add("print-rotate-neg90");
			} else if (rotatedIndices.has(idx)) {
				wrapper.classList.add("print-rotate-90");
			}
			syncRotateButtons();

			const applyRotation = (targetClass, otherClass) => {
				const willActivate = !wrapper.classList.contains(targetClass);
				wrapper.classList.remove(otherClass);
				wrapper.classList.toggle(targetClass, willActivate);
				syncRotateButtons();
				const isA4 = isA4ViewFn();
				this.savePrefs(isA4);
				if (isA4) {
					onRepaginate();
					wrapper._applyFit?.();
					wrapper._syncResizeBox?.();
					requestAnimationFrame(() => {
						wrapper.scrollIntoView({ behavior: "instant", block: "center" });
					});
				}
				document.dispatchEvent(new CustomEvent("mdviewer:diagram-status-refresh"));
			};

			btnLeft.addEventListener("click", (e) => {
				e.stopPropagation();
				applyRotation("print-rotate-neg90", "print-rotate-90");
			});

			btnRight.addEventListener("click", (e) => {
				e.stopPropagation();
				applyRotation("print-rotate-90", "print-rotate-neg90");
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
				btnGroup.appendChild(rotateGroup);
				btnGroup.appendChild(btnSkip);
			} else {
				wrapper.appendChild(rotateGroup);
				wrapper.appendChild(btnSkip);
			}
		});
	}

	savePrefs(isA4View) {
		const rotatedDiagrams = [];
		const rotatedDiagramsNeg = [];
		const skippedDiagrams = [];
		const wrappers = this.elements.docContainer?.querySelectorAll(".diagram-wrapper") || [];
		wrappers.forEach((w, idx) => {
			if (w.classList.contains("print-rotate-90")) rotatedDiagrams.push(idx);
			if (w.classList.contains("print-rotate-neg90")) rotatedDiagramsNeg.push(idx);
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
			rotatedDiagramsNeg: wrappers.length > 0 ? rotatedDiagramsNeg : (existing.rotatedDiagramsNeg || []),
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
