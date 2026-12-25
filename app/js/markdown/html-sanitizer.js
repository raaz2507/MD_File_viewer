/**
 * Sanitizes rendered HTML against XSS and protects currency `$` from KaTeX auto-render (SRP).
 */
export const HtmlSanitizer = Object.freeze({
	sanitizeAndInsert(container, rawHtml) {
		const tpl = document.createElement("template");
		tpl.innerHTML = rawHtml;
		this.sanitizeFragment(tpl.content);
		container.replaceChildren(tpl.content);
	},

	sanitizeFragment(root) {
		const blockedTags = ["SCRIPT", "STYLE", "LINK", "IFRAME", "OBJECT", "EMBED", "APPLET", "BASE", "META"];
		root.querySelectorAll(blockedTags.join(",")).forEach((el) => el.remove());

		const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
		const elements = [];
		let current = walker.nextNode();
		while (current) {
			elements.push(current);
			current = walker.nextNode();
		}

		elements.forEach((el) => {
			Array.from(el.attributes).forEach((attr) => {
				const name = attr.name.toLowerCase();
				const val = attr.value.trim();
				if (name.startsWith("on")) {
					el.removeAttribute(attr.name);
					return;
				}
				if ((name === "href" || name === "src" || name === "xlink:href") && /^(?:javascript|vbscript):/i.test(val)) {
					el.removeAttribute(attr.name);
				}
			});
		});
	},

	protectCurrencyDollars(container) {
		if (!container) return;
		const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
		const textNodes = [];
		let node = walker.nextNode();
		while (node) {
			const parent = node.parentElement;
			if (parent && !parent.closest("pre, code, script, style, .katex, .mermaid, .md-currency")) {
				if (/\$\d/.test(node.nodeValue || "")) {
					textNodes.push(node);
				}
			}
			node = walker.nextNode();
		}

		const currencyRegex = /(?<!\\)\$(\d+(?:[.,]\d+)?)(?=[\s),.;:!?]|$)/g;
		textNodes.forEach((textNode) => {
			const text = textNode.nodeValue || "";
			currencyRegex.lastIndex = 0;
			if (!currencyRegex.test(text)) return;

			currencyRegex.lastIndex = 0;
			const frag = document.createDocumentFragment();
			let lastIdx = 0;
			let match;
			while ((match = currencyRegex.exec(text)) !== null) {
				if (match.index > lastIdx) {
					frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
				}
				const dollarSpan = document.createElement("span");
				dollarSpan.className = "md-currency";
				dollarSpan.textContent = "$";
				frag.appendChild(dollarSpan);
				frag.appendChild(document.createTextNode(match[1]));
				lastIdx = match.index + match[0].length;
			}
			if (lastIdx < text.length) {
				frag.appendChild(document.createTextNode(text.slice(lastIdx)));
			}
			textNode.parentNode?.replaceChild(frag, textNode);
		});
	}
});
