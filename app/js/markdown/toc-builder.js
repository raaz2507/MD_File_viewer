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
	}
});
