/**
 * Builds the interactive Table of Contents (Outline) from document headings (SRP).
 */
window.MarkdownTocBuilder = Object.freeze({
	build(container, tocList, onHeadingSelect) {
		if (!tocList) return;
		const headings = Array.from(container.querySelectorAll("h1, h2, h3"));
		if (headings.length === 0) {
			tocList.innerHTML = `<div class="nav-empty-hint">No headings found in this document.</div>`;
			return;
		}

		tocList.innerHTML = `<div class="nav-category">Table of Contents (${headings.length})</div>`;
		headings.forEach((heading, idx) => {
			const level = Number(heading.tagName.slice(1));
			if (!heading.id) {
				const slug = (heading.textContent || "")
					.toLowerCase()
					.replace(/[^\w\s-]/g, "")
					.trim()
					.replace(/\s+/g, "-");
				heading.id = slug ? `${slug}-${idx}` : `section-${idx}`;
			}

			const item = document.createElement("button");
			item.type = "button";
			item.className = `nav-item toc-item toc-level-${level}`;
			item.title = heading.textContent || "";

			const label = document.createElement("span");
			label.className = "label";
			label.textContent = heading.textContent || "";

			item.appendChild(label);
			item.addEventListener("click", () => {
				heading.scrollIntoView({ behavior: "smooth", block: "start" });
				if (typeof onHeadingSelect === "function") onHeadingSelect();
			});
			tocList.appendChild(item);
		});
	}
});
