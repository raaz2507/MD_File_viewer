/**
 * Builds the interactive Table of Contents (Outline) from document headings
 * and updates the active entry on scroll (Scrollspy) (SRP).
 */
export const MarkdownTocBuilder = Object.freeze({
	build(container, tocList, onHeadingSelect) {
		const allHeadings = Array.from(container.querySelectorAll("h1, h2, h3, h4, h5, h6"));
		const slugCounts = new Map();
		allHeadings.forEach((heading, idx) => {
			if (!heading.id) {
				const base = (heading.textContent || "")
					.toLowerCase()
					.trim()
					.replace(/[^\w\s-]/g, "")
					.replace(/\s/g, "-") || `section-${idx}`;
				const count = slugCounts.get(base) || 0;
				slugCounts.set(base, count + 1);
				heading.id = count === 0 ? base : `${base}-${count}`;
			}
			if (!heading.querySelector(".md-heading-anchor")) {
				const anchor = document.createElement("a");
				anchor.className = "md-heading-anchor";
				anchor.href = `#${heading.id}`;
				anchor.textContent = "#";
				anchor.title = "Copy section link";
				anchor.setAttribute("aria-label", "Copy section link");
				anchor.addEventListener("click", async (e) => {
					e.preventDefault();
					heading.scrollIntoView({ behavior: "smooth", block: "start" });
					try {
						const url = `${window.location.href.split("#")[0]}#${heading.id}`;
						await navigator.clipboard.writeText(url);
						anchor.textContent = "✓";
						setTimeout(() => { anchor.textContent = "#"; }, 1200);
					} catch {}
				});
				heading.appendChild(anchor);
			}
		});

		if (!tocList) return;
		const headings = allHeadings.filter((h) => /^H[1-3]$/.test(h.tagName));
		if (headings.length === 0) {
			if (this.buildCodeOutline(container, tocList, onHeadingSelect)) return;
			tocList.innerHTML = `<div class="nav-empty-hint">No headings found in this document.</div>`;
			return;
		}

		tocList.innerHTML = `<div class="nav-category">Table of Contents (${headings.length})</div>`;
		headings.forEach((heading) => {
			const level = Number(heading.tagName.slice(1));

			const item = document.createElement("button");
			item.type = "button";
			item.className = `nav-item toc-item toc-level-${level}`;
			item.dataset.targetId = heading.id;
			item.title = heading.textContent || "";

			const label = document.createElement("span");
			label.className = "label";
			label.textContent = heading.textContent || "";

			item.appendChild(label);
			item.addEventListener("click", () => {
				this.setActiveItem(tocList, item);
				heading.scrollIntoView({ behavior: "smooth", block: "start" });
				if (typeof onHeadingSelect === "function") onHeadingSelect();
			});
			tocList.appendChild(item);
		});
	},

	setActiveItem(tocList, activeItem) {
		if (!tocList) return;
		tocList.querySelectorAll(".toc-item").forEach((el) => {
			const isMatch = el === activeItem;
			el.classList.toggle("active", isMatch);
			if (isMatch) {
				el.setAttribute("aria-current", "true");
			} else {
				el.removeAttribute("aria-current");
			}
		});
	},

	updateActive(container, tocList, scrollArea) {
		if (!container || !tocList || !scrollArea) return;
		const headings = Array.from(container.querySelectorAll("h1, h2, h3"));
		if (headings.length === 0) return;

		const scrollRect = scrollArea.getBoundingClientRect();
		const thresholdTop = scrollRect.top + 110;
		const atBottom = scrollArea.scrollTop + scrollArea.clientHeight >= scrollArea.scrollHeight - 4;

		let activeHeading = headings[0];
		if (atBottom) {
			activeHeading = headings[headings.length - 1];
		} else {
			for (let i = 0; i < headings.length; i++) {
				if (headings[i].getBoundingClientRect().top <= thresholdTop) {
					activeHeading = headings[i];
				} else {
					break;
				}
			}
		}

		if (!activeHeading?.id) return;
		const items = Array.from(tocList.querySelectorAll(".toc-item"));
		const targetItem = items.find((el) => el.dataset.targetId === activeHeading.id);
		if (!targetItem || targetItem.classList.contains("active")) return;

		this.setActiveItem(tocList, targetItem);
		if (tocList.closest(".floating-panel.open")) {
			targetItem.scrollIntoView({ block: "nearest" });
		}
	},

	buildCodeOutline(container, tocList, onHeadingSelect) {
		const rows = Array.from(container.querySelectorAll(".code-block-wrap .code-line-row"));
		if (rows.length === 0) return false;

		const symbols = [];
		const pyClassRe = /^(\s*)class\s+([A-Za-z_][A-Za-z0-9_]*)/;
		const pyDefRe = /^(\s*)(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/;
		const jsClassRe = /^\s*(?:export\s+(?:default\s+)?)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)/;
		const jsFnRe = /^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/;
		const jsArrowRe = /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][A-Za-z0-9_$]*)\s*=>/;
		const methodRe = /^\s*(?:public|private|protected|static|async|\s)*\b([A-Za-z_][A-Za-z0-9_]*)\s*\([^;]*\)\s*\{/;

		rows.forEach((row, idx) => {
			const text = row.querySelector(".code-line-text")?.textContent || "";
			let kind = "";
			let name = "";
			let level = 1;
			let m;

			if ((m = text.match(pyClassRe)) || (m = text.match(jsClassRe))) {
				kind = "class";
				name = m[2] || m[1];
				level = 1;
			} else if ((m = text.match(pyDefRe))) {
				kind = "def";
				name = m[2];
				level = m[1].length > 0 ? 2 : 1;
			} else if ((m = text.match(jsFnRe)) || (m = text.match(jsArrowRe))) {
				kind = "fn";
				name = m[1];
				level = 1;
			} else if ((m = text.match(methodRe)) && !/^(if|for|while|switch|catch|return)$/.test(m[1])) {
				kind = "fn";
				name = m[1];
				level = 2;
			}

			if (name) {
				symbols.push({ kind, name, level, line: idx + 1, row });
			}
		});

		if (symbols.length === 0) return false;

		tocList.innerHTML = `<div class="nav-category">Code Outline (${symbols.length})</div>`;
		symbols.forEach((sym) => {
			const item = document.createElement("button");
			item.type = "button";
			item.className = `nav-item toc-item toc-level-${sym.level}`;
			item.title = `${sym.kind} ${sym.name} (Line ${sym.line})`;

			const label = document.createElement("span");
			label.className = "label";
			label.textContent = `${sym.kind === "class" ? "◆" : "ƒ"} ${sym.name}  :${sym.line}`;

			item.appendChild(label);
			item.addEventListener("click", () => {
				this.setActiveItem(tocList, item);
				container.querySelectorAll(".code-line-row.is-line-targeted").forEach((r) => r.classList.remove("is-line-targeted"));
				sym.row.classList.add("is-line-targeted");
				sym.row.scrollIntoView({ behavior: "smooth", block: "center" });
				if (typeof onHeadingSelect === "function") onHeadingSelect();
			});
			tocList.appendChild(item);
		});
		return true;
	}
});
