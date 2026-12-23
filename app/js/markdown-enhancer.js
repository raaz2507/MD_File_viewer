import { CodeBlockEnhancer } from "./markdown/code-block-enhancer.js";
import { MarkdownImageViewer } from "./markdown/image-viewer.js";
import { TaskListEditor } from "./markdown/task-list-editor.js";
import { MarkdownTocBuilder } from "./markdown/toc-builder.js";

/**
 * Coordinates Markdown DOM enhancements: code blocks, tables, callouts, captions,
 * interactive images, task-list checkboxes, and TOC (SRP).
 */
export class MarkdownEnhancer {
	constructor(diagramConfig) {
		this.codeBlockEnhancer = new CodeBlockEnhancer();
		this.imageViewer = new MarkdownImageViewer(diagramConfig);
	}

	enhanceAll(container, tocList, options = {}) {
		const opts = typeof options === "function" ? { onHeadingSelect: options } : options;
		this.codeBlockEnhancer.enhance(container);
		this.enhanceTables(container);
		this.enhanceCallouts(container);
		this.enhanceCaptions(container);
		this.enhanceMathBlocks(container);
		this.enhanceLinks(container, opts.onOpenRelativeFile);
		TaskListEditor.enhance(container, opts.onTaskToggle);
		this.imageViewer?.enhance(container, opts.resolveImageUrl);
		MarkdownTocBuilder.build(container, tocList, opts.onHeadingSelect);
	}

	enhanceLinks(container, onOpenRelativeFile) {
		container.querySelectorAll("a[href]").forEach((link) => {
			const rawHref = (link.getAttribute("href") || "").trim();
			if (!rawHref) return;

			if (rawHref.startsWith("#")) {
				link.addEventListener("click", (e) => {
					e.preventDefault();
					const targetId = decodeURIComponent(rawHref.slice(1));
					const target = document.getElementById(targetId) || container.querySelector(`[id="${CSS.escape(targetId)}"]`);
					if (target) {
						target.scrollIntoView({ behavior: "smooth", block: "start" });
					}
				});
				return;
			}

			if (/^(?:https?:|mailto:|tel:)/i.test(rawHref)) {
				link.setAttribute("target", "_blank");
				link.setAttribute("rel", "noopener noreferrer");
				return;
			}

			const cleanPath = rawHref.split(/[?#]/)[0].toLowerCase();
			if (this.isMarkdownPath(cleanPath)) {
				link.addEventListener("click", (e) => {
					e.preventDefault();
					if (typeof onOpenRelativeFile === "function") {
						onOpenRelativeFile(rawHref);
					}
				});
			}
		});
	}

	isMarkdownPath(path) {
		return [".md", ".markdown", ".txt"].some((ext) => path.endsWith(ext));
	}

	enhanceMathBlocks(container) {
		container.querySelectorAll(".katex-display").forEach((block) => {
			if (block.querySelector(".btn-copy-tex")) return;
			const texAnn = block.querySelector('annotation[encoding="application/x-tex"]');
			const rawTex = (texAnn?.textContent || "").trim();
			if (!rawTex) return;

			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "btn-copy-tex";
			btn.textContent = "📋 TeX";
			btn.title = "Copy LaTeX source";
			btn.addEventListener("click", async () => {
				try {
					await navigator.clipboard.writeText(`$$\n${rawTex}\n$$`);
					btn.textContent = "✅";
				} catch {
					btn.textContent = "❌";
				}
				setTimeout(() => { btn.textContent = "📋 TeX"; }, 1400);
			});
			block.appendChild(btn);
		});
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
