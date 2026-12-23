/**
 * Shared Markdown line-walking helpers (DRY).
 * Skips fenced code blocks (``` or ~~~) safely.
 */
export const MDVMarkdownUtils = Object.freeze({
	walkLinesOutsideFences(markdownText, visitor) {
		const text = typeof markdownText === "string" ? markdownText : "";
		const eol = text.includes("\r\n") ? "\r\n" : "\n";
		const lines = text.split(/\r?\n/);
		let inFence = false;
		let fenceChar = "";

		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
			if (fenceMatch) {
				const ch = fenceMatch[1][0];
				if (!inFence) {
					inFence = true;
					fenceChar = ch;
				} else if (ch === fenceChar) {
					inFence = false;
					fenceChar = "";
				}
				const res = visitor(line, i, true, lines);
				if (res === false) break;
				continue;
			}
			const res = visitor(line, i, inFence, lines);
			if (res === false) break;
		}
		return { eol, lines };
	}
});
