/**
 * Coordinates Markdown DOM enhancements: code blocks, tables, callouts, captions, and TOC (SRP).
 */
class MarkdownEnhancer {
	constructor() {
		this.codeBlockEnhancer = new window.CodeBlockEnhancer();
	}

	enhanceAll(container, tocList, onHeadingSelect) {
		this.codeBlockEnhancer.enhance(container);
		this.enhanceTables(container);
		this.enhanceCallouts(container);
		this.enhanceCaptions(container);
		window.MarkdownTocBuilder.build(container, tocList, onHeadingSelect);
	}

	enhanceCaptions(container) {
		container.querySelectorAll("p").forEach((p) => {
			if (p.children.length !== 1 || p.firstElementChild?.tagName !== "EM") return;
			const text = (p.textContent || "").trim();
			if (/^(Figure|Table)\s+\d+/i.test(text)) {
				p.classList.add("doc-caption");
			}
		});
	}

	enhanceTables(container) {
		container.querySelectorAll("table").forEach((table) => {
			if (table.parentElement?.classList.contains("table-scroll-wrap")) return;
			const wrap = document.createElement("div");
			wrap.className = "table-scroll-wrap";
			table.parentNode?.insertBefore(wrap, table);
			wrap.appendChild(table);
		});
	}

	enhanceCallouts(container) {
		const calloutMap = {
			NOTE: { icon: "ℹ️", label: "Note", cls: "note" },
			TIP: { icon: "💡", label: "Tip", cls: "tip" },
			IMPORTANT: { icon: "❗", label: "Important", cls: "important" },
			WARNING: { icon: "⚠️", label: "Warning", cls: "warning" },
			CAUTION: { icon: "🛑", label: "Caution", cls: "caution" }
		};

		container.querySelectorAll("blockquote").forEach((bq) => {
			const firstP = bq.querySelector("p");
			if (!firstP) return;
			const match = firstP.innerHTML.match(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*\/?>|\n)?/i);
			if (!match) return;

			const key = match[1].toUpperCase();
			const meta = calloutMap[key];
			firstP.innerHTML = firstP.innerHTML.slice(match[0].length).trim();
			if (!firstP.innerHTML) firstP.remove();

			bq.classList.add("callout", `callout-${meta.cls}`);
			const title = document.createElement("div");
			title.className = "callout-title";
			title.textContent = `${meta.icon} ${meta.label}`;
			bq.prepend(title);
		});
	}
}
window.MarkdownEnhancer = MarkdownEnhancer;
