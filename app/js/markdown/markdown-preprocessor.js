import { MDVMarkdownUtils } from "../core/markdown-utils.js";
import { HtmlSanitizer } from "./html-sanitizer.js";

/**
 * Preprocesses Markdown extensions: YAML Frontmatter, Footnotes, Highlights, and Page Breaks (SRP + DRY).
 */
export const MarkdownPreprocessor = Object.freeze({
	extractFrontmatter(markdownText) {
		if (typeof markdownText !== "string") return { frontmatter: null, body: "" };
		const match = markdownText.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
		if (!match) return { frontmatter: null, body: markdownText };

		const body = markdownText.slice(match[0].length);
		const data = {};
		match[1].split(/\r?\n/).forEach((line) => {
			const kv = line.match(/^\s*([A-Za-z0-9_-]+)\s*:\s*(.+?)\s*$/);
			if (!kv) return;
			const key = kv[1].toLowerCase();
			const val = kv[2].trim();
			if (val.startsWith("[") && val.endsWith("]")) {
				data[key] = val.slice(1, -1).split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
			} else {
				data[key] = val.replace(/^["']|["']$/g, "");
			}
		});

		return { frontmatter: Object.keys(data).length > 0 ? data : null, body };
	},

	buildFrontmatterCard(data) {
		if (!data) return null;
		const card = document.createElement("section");
		card.className = "doc-frontmatter-card";
		card.setAttribute("aria-label", "Document Metadata");

		if (data.title) {
			const title = document.createElement("div");
			title.className = "fm-title";
			title.textContent = data.title;
			card.appendChild(title);
		}

		const metaItems = [];
		if (data.author) metaItems.push(`✍️ ${data.author}`);
		if (data.date) metaItems.push(`📅 ${data.date}`);
		if (data.version) metaItems.push(`🏷️ v${data.version}`);
		Object.keys(data).forEach((k) => {
			if (!["title", "author", "date", "version", "tags"].includes(k) && !Array.isArray(data[k])) {
				metaItems.push(`${k}: ${data[k]}`);
			}
		});

		if (metaItems.length > 0) {
			const metaRow = document.createElement("div");
			metaRow.className = "fm-meta-row";
			metaItems.forEach((text) => {
				const span = document.createElement("span");
				span.className = "fm-meta-item";
				span.textContent = text;
				metaRow.appendChild(span);
			});
			card.appendChild(metaRow);
		}

		if (Array.isArray(data.tags) && data.tags.length > 0) {
			const tagsRow = document.createElement("div");
			tagsRow.className = "fm-tags-row";
			data.tags.forEach((tag) => {
				const pill = document.createElement("span");
				pill.className = "fm-tag";
				pill.textContent = `#${tag}`;
				tagsRow.appendChild(pill);
			});
			card.appendChild(tagsRow);
		}

		return card;
	},

	preprocessMarkdown(markdownText) {
		const { frontmatter, body } = this.extractFrontmatter(markdownText);
		const footnoteDefs = new Map();
		const keptLines = [];
		let skipNextCount = 0;

		const { eol } = MDVMarkdownUtils.walkLinesOutsideFences(body, (line, idx, inFence, allLines) => {
			if (skipNextCount > 0) {
				skipNextCount--;
				return;
			}
			if (!inFence) {
				const defMatch = line.match(/^\[\^([^\]]+)\]:\s*(.*)$/);
				if (defMatch) {
					const id = defMatch[1].trim();
					let text = defMatch[2];
					let lookAhead = idx + 1;
					while (lookAhead < allLines.length && /^(?: {2,}|\t)\S/.test(allLines[lookAhead])) {
						text += " " + allLines[lookAhead].trim();
						skipNextCount++;
						lookAhead++;
					}
					footnoteDefs.set(id, text.trim());
					return;
				}
				if (/^\s*<!--\s*pagebreak\s*-->\s*$/i.test(line)) {
					keptLines.push('<div class="page-break"></div>');
					return;
				}
			}
			keptLines.push(line);
		});

		const orderedIds = [];
		const idToNum = new Map();
		const bodyJoined = keptLines.join(eol);

		const { lines: finalLines } = MDVMarkdownUtils.walkLinesOutsideFences(bodyJoined, (line, idx, inFence, allLines) => {
			if (inFence) {
				const fenceHighlight = line.match(/^(\s*(?:`{3,}|~{3,})[A-Za-z0-9_+-]+)\s+(\{[\d,\s-]+\})\s*$/);
				if (fenceHighlight) {
					allLines[idx] = `${fenceHighlight[1]}${fenceHighlight[2].replace(/\s+/g, "")}`;
				}
				return;
			}
			allLines[idx] = line
				.split(/(`[^`]*`)/g)
				.map((segment, segIdx) => {
					if (segIdx % 2 === 1) return segment;
					return segment
						.replace(/==([^=\n]+)==/g, '<mark class="md-highlight">$1</mark>')
						.replace(/\[\^([^\]]+)\]/g, (full, rawId) => {
							const id = rawId.trim();
							if (!footnoteDefs.has(id)) return full;
							if (!idToNum.has(id)) {
								orderedIds.push(id);
								idToNum.set(id, orderedIds.length);
							}
							const safeId = id.replace(/[^A-Za-z0-9_-]/g, "_");
							return `<sup class="md-footnote-ref"><a href="#fn-${safeId}" id="fnref-${safeId}">[${idToNum.get(id)}]</a></sup>`;
						});
				})
				.join("");
		});

		return {
			frontmatter,
			markdown: finalLines.join(eol),
			footnotes: orderedIds.map((id) => ({ id, num: idToNum.get(id), text: footnoteDefs.get(id) }))
		};
	},

	buildFootnotesSection(footnotes, parseInline) {
		if (!footnotes || footnotes.length === 0) return null;
		const section = document.createElement("section");
		section.className = "md-footnotes";
		section.setAttribute("aria-label", "Footnotes");

		const ol = document.createElement("ol");
		footnotes.forEach((fn) => {
			const li = document.createElement("li");
			li.id = `fn-${fn.id}`;
			const rawHtml = typeof parseInline === "function" ? parseInline(fn.text) : fn.text;
			const tpl = document.createElement("template");
			tpl.innerHTML = rawHtml;
			HtmlSanitizer.sanitizeFragment(tpl.content);
			li.appendChild(tpl.content);

			const back = document.createElement("a");
			back.href = `#fnref-${fn.id}`;
			back.className = "md-footnote-back";
			back.title = "Back to reference";
			back.textContent = " ↩";
			li.appendChild(back);
			ol.appendChild(li);
		});

		section.append(document.createElement("hr"), ol);
		return section;
	}
});
