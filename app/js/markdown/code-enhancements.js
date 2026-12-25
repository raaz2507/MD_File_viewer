import { MDVDomUtils } from "../core/dom-utils.js";

/**
 * Adds file stats/validation bar, collapsible JSON Tree view, and interactive
 * CSV/TSV table sorting + Raw toggle for code/data documents (SRP).
 */
export const CodeDocumentEnhancer = Object.freeze({
	enhance(docContainer, formatted, rawContent) {
		if (!docContainer || !formatted) return;
		if (formatted.kind !== "code" && formatted.kind !== "text" && formatted.kind !== "table") return;

		const text = typeof rawContent === "string" ? rawContent : "";
		const lineCount = text ? text.split(/\r?\n/).length : 0;
		const sizeStr = MDVDomUtils.formatBytes(new Blob([text]).size);
		const langLabel = (formatted.lang || formatted.kind || "FILE").toUpperCase();

		const bar = document.createElement("div");
		bar.className = "code-meta-bar print-skip";

		const infoGroup = document.createElement("div");
		infoGroup.className = "code-meta-info";

		const badge = document.createElement("span");
		badge.className = "code-meta-pill";
		badge.textContent = `${langLabel} • ${lineCount} lines • ${sizeStr}`;
		infoGroup.appendChild(badge);

		if (formatted.lang === "json") {
			const validPill = document.createElement("span");
			validPill.className = `code-meta-status ${formatted.jsonValid ? "is-valid" : "is-invalid"}`;
			validPill.textContent = formatted.jsonValid ? "✓ Valid JSON" : `✕ ${formatted.jsonError}`;
			infoGroup.appendChild(validPill);
		}

		bar.appendChild(infoGroup);

		// JSON Tree / Code view toggle
		if (formatted.lang === "json" && formatted.jsonValid && formatted.parsedJson !== undefined) {
			const codeWrap = docContainer.querySelector(".code-block-wrap");
			if (codeWrap) {
				const actions = document.createElement("div");
				actions.className = "code-meta-actions";

				const treeContainer = document.createElement("div");
				treeContainer.className = "mdv-json-tree";
				treeContainer.hidden = true;

				const btnCode = document.createElement("button");
				btnCode.type = "button";
				btnCode.className = "code-meta-btn is-active";
				btnCode.textContent = "Code";

				const btnTree = document.createElement("button");
				btnTree.type = "button";
				btnTree.className = "code-meta-btn";
				btnTree.textContent = "Tree";

				const btnExpandAll = document.createElement("button");
				btnExpandAll.type = "button";
				btnExpandAll.className = "code-meta-btn";
				btnExpandAll.textContent = "Expand All";
				btnExpandAll.hidden = true;

				const btnCollapseAll = document.createElement("button");
				btnCollapseAll.type = "button";
				btnCollapseAll.className = "code-meta-btn";
				btnCollapseAll.textContent = "Collapse All";
				btnCollapseAll.hidden = true;

				let treeBuilt = false;
				btnCode.addEventListener("click", () => {
					btnCode.classList.add("is-active");
					btnTree.classList.remove("is-active");
					codeWrap.hidden = false;
					treeContainer.hidden = true;
					btnExpandAll.hidden = true;
					btnCollapseAll.hidden = true;
				});

				btnTree.addEventListener("click", () => {
					if (!treeBuilt) {
						treeBuilt = true;
						treeContainer.appendChild(this.buildJsonNode("root", formatted.parsedJson, "$", true));
					}
					btnTree.classList.add("is-active");
					btnCode.classList.remove("is-active");
					codeWrap.hidden = true;
					treeContainer.hidden = false;
					btnExpandAll.hidden = false;
					btnCollapseAll.hidden = false;
				});

				btnExpandAll.addEventListener("click", () => {
					treeContainer.querySelectorAll(".json-branch").forEach((b) => b.classList.remove("is-collapsed"));
				});
				btnCollapseAll.addEventListener("click", () => {
					treeContainer.querySelectorAll(".json-branch").forEach((b, idx) => {
						if (idx > 0) b.classList.add("is-collapsed");
					});
				});

				actions.append(btnCode, btnTree, btnExpandAll, btnCollapseAll);
				bar.appendChild(actions);
				docContainer.prepend(bar);
				codeWrap.after(treeContainer);
				return;
			}
		}

		// CSV/TSV Interactive Table Sort + Raw toggle
		if (formatted.kind === "table") {
			const tableWrap = docContainer.querySelector(".table-scroll-wrap");
			const table = tableWrap?.querySelector("table");
			if (tableWrap && table) {
				this.makeTableSortable(table);
				const rows = table.querySelectorAll("tbody tr").length;
				const cols = table.querySelectorAll("thead th").length;
				badge.textContent = `${langLabel} • ${rows} rows × ${cols} cols • ${sizeStr}`;

				const actions = document.createElement("div");
				actions.className = "code-meta-actions";

				const rawPre = document.createElement("pre");
				rawPre.className = "csv-raw-pre";
				rawPre.textContent = text;
				rawPre.hidden = true;

				const btnTable = document.createElement("button");
				btnTable.type = "button";
				btnTable.className = "code-meta-btn is-active";
				btnTable.textContent = "Table";

				const btnRaw = document.createElement("button");
				btnRaw.type = "button";
				btnRaw.className = "code-meta-btn";
				btnRaw.textContent = "Raw";

				btnTable.addEventListener("click", () => {
					btnTable.classList.add("is-active");
					btnRaw.classList.remove("is-active");
					tableWrap.hidden = false;
					rawPre.hidden = true;
				});
				btnRaw.addEventListener("click", () => {
					btnRaw.classList.add("is-active");
					btnTable.classList.remove("is-active");
					tableWrap.hidden = true;
					rawPre.hidden = false;
				});

				actions.append(btnTable, btnRaw);
				bar.appendChild(actions);
				docContainer.prepend(bar);
				tableWrap.after(rawPre);
				return;
			}
		}

		docContainer.prepend(bar);
	},

	makeTableSortable(table) {
		const ths = Array.from(table.querySelectorAll("thead th"));
		const tbody = table.querySelector("tbody");
		if (!tbody || ths.length === 0) return;

		ths.forEach((th, colIdx) => {
			th.classList.add("is-sortable-col");
			th.title = "Click to sort column";
			th.addEventListener("click", () => {
				const prevDir = th.dataset.sortDir;
				const nextDir = prevDir === "asc" ? "desc" : "asc";
				ths.forEach((h) => {
					delete h.dataset.sortDir;
					h.removeAttribute("aria-sort");
				});
				th.dataset.sortDir = nextDir;
				th.setAttribute("aria-sort", nextDir === "asc" ? "ascending" : "descending");

				const rows = Array.from(tbody.querySelectorAll("tr"));
				rows.sort((a, b) => {
					const av = (a.children[colIdx]?.textContent || "").trim();
					const bv = (b.children[colIdx]?.textContent || "").trim();
					const an = Number(av);
					const bn = Number(bv);
					const cmp = !Number.isNaN(an) && !Number.isNaN(bn) && av !== "" && bv !== ""
						? an - bn
						: av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" });
					return nextDir === "asc" ? cmp : -cmp;
				});
				rows.forEach((r) => tbody.appendChild(r));
			});
		});
	},

	buildJsonNode(key, value, path, isRoot = false) {
		const isArr = Array.isArray(value);
		const isObj = value !== null && typeof value === "object";

		if (!isObj) {
			const leaf = document.createElement("div");
			leaf.className = "json-leaf";

			const keySpan = document.createElement("span");
			keySpan.className = "json-key";
			keySpan.textContent = isRoot ? "" : `${key}: `;
			keySpan.title = `Copy path: ${path}`;
			keySpan.addEventListener("click", () => this.copyPath(path));

			const valSpan = document.createElement("span");
			const type = value === null ? "null" : typeof value;
			valSpan.className = `json-val json-val--${type}`;
			valSpan.textContent = type === "string" ? `"${value}"` : String(value);

			leaf.append(keySpan, valSpan);
			return leaf;
		}

		const entries = isArr ? value.map((v, i) => [String(i), v]) : Object.entries(value);
		const branch = document.createElement("div");
		branch.className = "json-branch";

		const header = document.createElement("div");
		header.className = "json-branch-header";

		const toggle = document.createElement("button");
		toggle.type = "button";
		toggle.className = "json-toggle-btn";
		toggle.textContent = "▾";
		toggle.setAttribute("aria-label", "Toggle JSON branch");

		const keySpan = document.createElement("span");
		keySpan.className = "json-key";
		keySpan.textContent = isRoot ? (isArr ? "Array" : "Object") : `${key}`;
		keySpan.title = `Copy path: ${path}`;
		keySpan.addEventListener("click", (e) => {
			e.stopPropagation();
			this.copyPath(path);
		});

		const metaSpan = document.createElement("span");
		metaSpan.className = "json-branch-meta";
		metaSpan.textContent = isArr ? `[${entries.length}]` : `{${entries.length}}`;

		header.append(toggle, keySpan, metaSpan);
		header.addEventListener("click", () => branch.classList.toggle("is-collapsed"));

		const children = document.createElement("div");
		children.className = "json-children";
		entries.forEach(([k, v]) => {
			const childPath = isArr ? `${path}[${k}]` : `${path}.${k}`;
			children.appendChild(this.buildJsonNode(k, v, childPath, false));
		});

		branch.append(header, children);
		return branch;
	},

	async copyPath(path) {
		try {
			await navigator.clipboard.writeText(path);
			MDVDomUtils.showToast(`Copied path: ${path}`);
		} catch {}
	}
});
