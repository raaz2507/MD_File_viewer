/**
 * Analyzes all Mermaid diagrams into 3 status tiers (🟢 OK, 🟡 Rotate-Fixable,
 * 🔴 Critical) and renders a styled <ol> card list in the left Status Panel (SRP).
 */
export class DiagramStatusPanel {
	constructor(panelEl, onDiagramSelect = null) {
		this.panelEl = panelEl;
		this.onDiagramSelect = onDiagramSelect;
		this.listEl = panelEl?.querySelector("#diagram-status-list") || null;
		this.summaryEl = panelEl?.querySelector("#diagram-status-summary") || null;
	}

	detectDiagramType(code = "") {
		const clean = code.replace(/^\s*%%\{[\s\S]*?\}%%\s*/g, "").trim();
		const first = (clean.split(/\s+/)[0] || "").toLowerCase();
		if (first === "erdiagram") return "ER Diagram";
		if (first === "flowchart" || first === "graph") return "Flowchart";
		if (first === "sequencediagram") return "Sequence";
		if (first === "classdiagram") return "Class";
		if (first === "statediagram" || first === "statediagram-v2") return "State";
		if (first === "gantt") return "Gantt";
		if (first === "mindmap") return "Mindmap";
		return "Diagram";
	}

	getSvgBaseSize(wrapper, svg) {
		if (wrapper._baseWidth > 0 && wrapper._baseHeight > 0) {
			return { w: wrapper._baseWidth, h: wrapper._baseHeight };
		}
		if (!svg) return { w: 0, h: 0 };
		const vb = svg.viewBox?.baseVal;
		if (vb && vb.width > 0 && vb.height > 0) {
			return { w: vb.width, h: vb.height };
		}
		try {
			const bbox = svg.getBBox();
			if (bbox && bbox.width > 0 && bbox.height > 0) {
				return { w: bbox.width, h: bbox.height };
			}
		} catch {
			// Ignore getBBox errors on hidden SVGs.
		}
		const maxW = parseFloat(svg.style?.maxWidth || "0");
		const attrW = svg.getAttribute("width") || "";
		const attrH = svg.getAttribute("height") || "";
		const wPx = attrW.endsWith("%") ? maxW : parseFloat(attrW || "0");
		const hPx = attrH.endsWith("%") ? 0 : parseFloat(attrH || "0");
		if (wPx > 0 && hPx > 0) {
			return { w: wPx, h: hPx };
		}
		const rect = svg.getBoundingClientRect();
		return { w: wPx || rect.width || 0, h: rect.height || 0 };
	}

	getMinFontSizePx(svg) {
		const nodes = Array.from(svg.querySelectorAll("text, tspan, foreignObject span, foreignObject div"));
		let minFs = Infinity;
		let checked = 0;
		for (const el of nodes) {
			if (!el.textContent?.trim()) continue;
			const fs = parseFloat(getComputedStyle(el).fontSize || "0");
			if (Number.isFinite(fs) && fs >= 6) {
				if (fs < minFs) minFs = fs;
				checked++;
				if (checked >= 300) break;
			}
		}
		return Number.isFinite(minFs) ? minFs : 14;
	}

	getBounds(wrapper, isA4View) {
		if (isA4View) {
			const a4Page = wrapper.closest(".a4-page");
			if (a4Page) {
				const cs = getComputedStyle(a4Page);
				const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
				const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
				return {
					maxW: Math.max(80, a4Page.clientWidth - padX),
					maxH: Math.max(120, a4Page.clientHeight - padY - 70)
				};
			}
		}
		const viewport = wrapper.querySelector(".diagram-viewport");
		const docContainer = wrapper.closest("#doc-container");
		const w = Math.max(120, (docContainer?.clientWidth || viewport?.clientWidth || wrapper.clientWidth || 720) - 40);
		return { maxW: w, maxH: Infinity };
	}

	analyze(docContainer, isA4View = false) {
		if (!this.panelEl || !this.listEl || !this.summaryEl || !docContainer) return;

		const wrappers = Array.from(docContainer.querySelectorAll(".diagram-wrapper"));
		this.summaryEl.innerHTML = "";
		this.listEl.innerHTML = "";

		if (wrappers.length === 0) {
			this.listEl.innerHTML = `<li class="diagram-status-empty">No diagrams in this document.</li>`;
			return;
		}

		let okCount = 0;
		let warnCount = 0;
		let redCount = 0;
		const items = [];

		wrappers.forEach((wrapper, idx) => {
			const pageLabel = wrapper.closest(".a4-page")?.getAttribute("data-page-number") || "";
			const typeLabel = this.detectDiagramType(wrapper._diagramCode || "");
			const svg = wrapper.querySelector("svg");
			if (!svg) {
				items.push({ wrapper, index: idx + 1, typeLabel, level: "pending", pageLabel });
				return;
			}

			const { w: baseW, h: baseH } = this.getSvgBaseSize(wrapper, svg);
			if (baseW <= 0 || baseH <= 0) {
				items.push({ wrapper, index: idx + 1, typeLabel, level: "pending", pageLabel });
				return;
			}

			const minFontPx = this.getMinFontSizePx(svg);
			const { maxW, maxH } = this.getBounds(wrapper, isA4View);
			const isRotated = wrapper.classList.contains("print-rotate-90") || wrapper.classList.contains("print-rotate-neg90");
			const rect = svg.getBoundingClientRect();
			const domScale = !isRotated && rect.width > 0 ? Math.min(1, rect.width / baseW) : 1;

			const normalFit = Math.min(1, maxW / baseW, maxH / baseH, domScale);
			const rotatedFit = Math.min(1, maxW / baseH, maxH / baseW);
			const activeFit = isRotated ? rotatedFit : normalFit;
			const effFontPx = minFontPx * activeFit;

			const isReadable = effFontPx >= 11.5 && activeFit >= 0.82;
			const canSolveByRotate =
				!isReadable &&
				!isRotated &&
				rotatedFit > normalFit * 1.12 &&
				(minFontPx * rotatedFit >= 10.5 || rotatedFit >= 0.7);

			let level = "ok";
			if (!isReadable) {
				level = canSolveByRotate ? "warn" : "red";
			}

			if (level === "ok") okCount++;
			else if (level === "warn") warnCount++;
			else redCount++;

			items.push({
				wrapper,
				index: idx + 1,
				typeLabel,
				level,
				pct: Math.round(activeFit * 100),
				rotPct: Math.round(rotatedFit * 100),
				effFontPx: Math.round(effFontPx * 10) / 10,
				isRotated,
				pageLabel
			});
		});

		const badges = [
			{ cls: "is-ok", text: `🟢 ${okCount} OK` },
			{ cls: "is-warn", text: `🟡 ${warnCount} Rotate` },
			{ cls: "is-red", text: `🔴 ${redCount} Critical` }
		];
		badges.forEach((b) => {
			const span = document.createElement("span");
			span.className = `status-badge ${b.cls}`;
			span.textContent = b.text;
			this.summaryEl.appendChild(span);
		});

		items.forEach((item) => {
			const li = document.createElement("li");
			li.className = "diagram-status-li";

			const card = document.createElement("button");
			card.type = "button";
			card.className = `diagram-status-card is-${item.level}`;

			const topRow = document.createElement("div");
			topRow.className = "status-card-top";

			const title = document.createElement("span");
			title.className = "status-card-title";
			title.textContent = `${item.index}. ${item.typeLabel}${item.pageLabel ? ` · ${item.pageLabel}` : ""}`;

			const badge = document.createElement("span");
			badge.className = `status-card-badge is-${item.level}`;
			if (item.level === "pending") badge.textContent = "⚪ Pending";
			else if (item.level === "ok") badge.textContent = "🟢 OK";
			else if (item.level === "warn") badge.textContent = "🟡 Rotate 90°";
			else badge.textContent = "🔴 Critical";

			topRow.append(title, badge);

			const meta = document.createElement("div");
			meta.className = "status-card-meta";
			if (item.level === "pending") {
				meta.textContent = "Click to scroll & render diagram";
			} else if (item.level === "ok") {
				meta.textContent = `Scale ${item.pct}% · Font ~${item.effFontPx}px — Readable`;
			} else if (item.level === "warn") {
				meta.textContent = `Scale ${item.pct}% · Font ~${item.effFontPx}px → Rotate 90° gives ${item.rotPct}%`;
			} else {
				const reason = item.isRotated ? "Still small after 90° rotate" : "Rotate won't fix — use Fullscreen / Landscape A4";
				meta.textContent = `Scale ${item.pct}% · Font ~${item.effFontPx}px — ${reason}`;
			}

			card.append(topRow, meta);
			card.addEventListener("click", () => {
				item.wrapper.scrollIntoView({ behavior: "smooth", block: "center" });
				item.wrapper.classList.remove("status-highlight");
				void item.wrapper.offsetWidth;
				item.wrapper.classList.add("status-highlight");
				setTimeout(() => item.wrapper.classList.remove("status-highlight"), 1600);
				if (typeof this.onDiagramSelect === "function") {
					this.onDiagramSelect();
				}
			});

			li.appendChild(card);
			this.listEl.appendChild(li);
		});
	}
}
