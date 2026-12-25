const CODE_LANG_MAP = Object.freeze({
	".js": "javascript",
	".mjs": "javascript",
	".cjs": "javascript",
	".ts": "typescript",
	".py": "python",
	".html": "html",
	".htm": "html",
	".css": "css",
	".xml": "xml",
	".yaml": "yaml",
	".yml": "yaml",
	".sql": "sql",
	".sh": "bash",
	".ps1": "powershell",
	".bat": "dos",
	".java": "java",
	".kt": "kotlin",
	".c": "c",
	".cpp": "cpp",
	".go": "go",
	".rs": "rust",
	".ini": "ini",
	".conf": "ini"
});

function escapeHtml(text) {
	return String(text)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

function wrapFence(lang, code) {
	const text = String(code || "");
	const backtickRuns = text.match(/`+/g) || [];
	const maxRun = backtickRuns.reduce((m, s) => Math.max(m, s.length), 2);
	const fence = "`".repeat(maxRun + 1);
	return `${fence}${lang}\n${text}\n${fence}`;
}

function parseDelimitedRows(text, delimiter) {
	const rows = [];
	let row = [];
	let field = "";
	let inQuotes = false;

	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		const next = text[i + 1];
		if (inQuotes) {
			if (ch === '"' && next === '"') {
				field += '"';
				i++;
			} else if (ch === '"') {
				inQuotes = false;
			} else {
				field += ch;
			}
		} else if (ch === '"') {
			inQuotes = true;
		} else if (ch === delimiter) {
			row.push(field);
			field = "";
		} else if (ch === "\r" && next === "\n") {
			row.push(field);
			rows.push(row);
			row = [];
			field = "";
			i++;
		} else if (ch === "\n" || ch === "\r") {
			row.push(field);
			rows.push(row);
			row = [];
			field = "";
		} else {
			field += ch;
		}
	}
	if (field.length > 0 || row.length > 0) {
		row.push(field);
		rows.push(row);
	}
	return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function delimitedToMarkdownTable(text, delimiter) {
	const rows = parseDelimitedRows(text, delimiter);
	if (rows.length === 0) return "*Empty table*";

	const colCount = Math.max(...rows.map((r) => r.length));
	const normCell = (val) => String(val ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
	const formatRow = (r) => {
		const cells = Array.from({ length: colCount }, (_, idx) => normCell(r[idx]));
		return `| ${cells.join(" | ")} |`;
	};

	const header = formatRow(rows[0]);
	const separator = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;
	const body = rows.slice(1).map(formatRow);
	return [header, separator, ...body].join("\n");
}

/**
 * Formats non-Markdown text, diagram, data, and code files into renderable output
 * using existing Markdown/Mermaid/Highlight.js pipelines without extra libraries (SRP).
 */
export const DocumentFormatter = Object.freeze({
	getExtension(fileName = "") {
		const clean = String(fileName).split(/[?#]/)[0].trim().toLowerCase();
		const dotIdx = clean.lastIndexOf(".");
		return dotIdx !== -1 ? clean.slice(dotIdx) : "";
	},

	format(fileName, content) {
		const text = typeof content === "string" ? content : "";
		const ext = this.getExtension(fileName);

		if (ext === ".txt" || ext === ".log") {
			return { kind: "text", lang: "plaintext", rawText: text, html: `<pre class="plain-text-doc"><code class="language-plaintext">${escapeHtml(text)}</code></pre>` };
		}
		if (ext === ".mmd" || ext === ".mermaid") {
			return { kind: "mermaid", markdown: wrapFence("mermaid", text) };
		}
		if (ext === ".json") {
			let formatted = text;
			let jsonValid = true;
			let jsonError = "";
			let parsedJson = null;
			try {
				parsedJson = JSON.parse(text);
				formatted = JSON.stringify(parsedJson, null, 2);
			} catch (err) {
				jsonValid = false;
				jsonError = err?.message || "Invalid JSON";
			}
			return {
				kind: "code",
				lang: "json",
				rawText: text,
				jsonValid,
				jsonError,
				parsedJson,
				markdown: wrapFence("json", formatted)
			};
		}
		if (ext === ".csv" || ext === ".tsv") {
			const delim = ext === ".tsv" ? "\t" : ",";
			return {
				kind: "table",
				lang: ext.slice(1),
				rawText: text,
				markdown: delimitedToMarkdownTable(text, delim)
			};
		}
		if (CODE_LANG_MAP[ext]) {
			return {
				kind: "code",
				lang: CODE_LANG_MAP[ext],
				rawText: text,
				markdown: wrapFence(CODE_LANG_MAP[ext], text)
			};
		}
		return { kind: "markdown", markdown: text };
	}
});
