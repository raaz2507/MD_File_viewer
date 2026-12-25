/**
 * In-document text search with match highlighting and next/prev navigation (SRP).
 */
export class DocSearchController {
	constructor() {
		this.hits = [];
		this.currentIndex = -1;
		this.caseSensitive = false;
	}

	init(elements, getContainer) {
		this.input = elements.quickSearchInput;
		this.countEl = elements.quickSearchCount;
		this.btnPrev = elements.btnSearchPrev;
		this.btnNext = elements.btnSearchNext;
		this.btnCase = elements.btnSearchCase;
		this.btnClear = elements.btnSearchClear;
		this.getContainer = getContainer;

		let searchTimer = null;
		this.input?.addEventListener("input", () => {
			clearTimeout(searchTimer);
			searchTimer = setTimeout(() => {
				this.search(this.getContainer?.(), this.input.value);
			}, 120);
		});

		this.input?.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				e.preventDefault();
				if (e.shiftKey) this.prev();
				else this.next();
			} else if (e.key === "Escape") {
				this.clearSearch();
				this.input.blur();
			}
		});

		this.btnNext?.addEventListener("click", () => this.next());
		this.btnPrev?.addEventListener("click", () => this.prev());
		this.btnClear?.addEventListener("click", () => {
			this.clearSearch();
			this.input?.focus();
		});
		this.btnCase?.addEventListener("click", () => {
			this.caseSensitive = !this.caseSensitive;
			this.btnCase.classList.toggle("active", this.caseSensitive);
			this.btnCase.setAttribute("aria-pressed", String(this.caseSensitive));
			this.search(this.getContainer?.(), this.input?.value || "");
		});
	}

	focusInput() {
		if (!this.input) return;
		this.input.focus();
		this.input.select();
	}

	clearSearch() {
		if (this.input) this.input.value = "";
		this.clearHighlights(this.getContainer?.());
		this.hits = [];
		this.currentIndex = -1;
		this.updateCount();
	}

	clearHighlights(container) {
		if (!container) return;
		const marks = Array.from(container.querySelectorAll("mark.md-search-hit"));
		marks.forEach((mark) => {
			const parent = mark.parentNode;
			if (!parent) return;
			parent.replaceChild(document.createTextNode(mark.textContent || ""), mark);
			parent.normalize();
		});
	}

	search(container, rawQuery) {
		this.clearHighlights(container);
		this.hits = [];
		this.currentIndex = -1;

		const query = (rawQuery || "").trim();
		if (!container || !query) {
			this.updateCount();
			return;
		}

		// Go to Line (:120)
		const lineMatch = query.match(/^:(\d+)$/);
		if (lineMatch) {
			const targetLine = Number(lineMatch[1]);
			const rows = Array.from(container.querySelectorAll(".code-line-row"));
			rows.forEach((r) => r.classList.remove("is-line-targeted"));
			const row = rows.find((r) => Number(r.dataset.line) === targetLine) || rows[targetLine - 1];
			if (row) {
				row.classList.add("is-line-targeted");
				row.scrollIntoView({ behavior: "smooth", block: "center" });
				if (this.countEl) this.countEl.textContent = `Line ${targetLine}/${rows.length}`;
			} else if (this.countEl) {
				this.countEl.textContent = rows.length ? `0/${rows.length}` : "No lines";
			}
			return;
		}

		const needle = this.caseSensitive ? query : query.toLowerCase();
		const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
		const textNodes = [];
		let node = walker.nextNode();
		while (node) {
			const parent = node.parentElement;
			if (
				parent &&
				!parent.closest("script, style, .katex-mathml, .diagram-toolbar, .diagram-corner-actions, .btn-fullscreen-close")
			) {
				const text = node.nodeValue || "";
				const hay = this.caseSensitive ? text : text.toLowerCase();
				if (hay.includes(needle)) {
					textNodes.push(node);
				}
			}
			node = walker.nextNode();
		}

		textNodes.forEach((textNode) => {
			const text = textNode.nodeValue || "";
			const hay = this.caseSensitive ? text : text.toLowerCase();
			const frag = document.createDocumentFragment();
			let start = 0;
			let idx = hay.indexOf(needle, start);
			while (idx !== -1) {
				if (idx > start) {
					frag.appendChild(document.createTextNode(text.slice(start, idx)));
				}
				const mark = document.createElement("mark");
				mark.className = "md-search-hit";
				mark.textContent = text.slice(idx, idx + query.length);
				frag.appendChild(mark);
				this.hits.push(mark);
				start = idx + query.length;
				idx = hay.indexOf(needle, start);
			}
			if (start < text.length) {
				frag.appendChild(document.createTextNode(text.slice(start)));
			}
			textNode.parentNode?.replaceChild(frag, textNode);
		});

		if (this.hits.length > 0) {
			this.goTo(0);
		} else {
			this.updateCount();
		}
	}

	next() {
		if (this.hits.length === 0) return;
		this.goTo((this.currentIndex + 1) % this.hits.length);
	}

	prev() {
		if (this.hits.length === 0) return;
		this.goTo((this.currentIndex - 1 + this.hits.length) % this.hits.length);
	}

	goTo(index) {
		if (this.hits.length === 0) return;
		this.hits.forEach((el) => el.classList.remove("is-current"));
		this.currentIndex = index;
		const current = this.hits[this.currentIndex];
		current.classList.add("is-current");
		current.scrollIntoView({ behavior: "smooth", block: "center" });
		this.updateCount();
	}

	updateCount() {
		if (!this.countEl) return;
		if (this.hits.length === 0) {
			this.countEl.textContent = "0/0";
		} else {
			this.countEl.textContent = `${this.currentIndex + 1}/${this.hits.length}`;
		}
	}
}
