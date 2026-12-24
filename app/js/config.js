/**
 * Central configuration for Universal MD Reader (Zero Hardcoding).
 */
export const MDViewerConfig = Object.freeze({
	appName: "Universal MD Reader",
	acceptedExtensions: [
		".md", ".markdown", ".txt", ".log", ".mmd", ".mermaid",
		".json", ".csv", ".tsv", ".yaml", ".yml", ".xml",
		".html", ".htm", ".css", ".js", ".mjs", ".cjs", ".ts",
		".py", ".sql", ".sh", ".ps1", ".bat", ".java", ".kt",
		".c", ".cpp", ".go", ".rs", ".ini", ".conf", ".pdf"
	],
	defaultTheme: "dark",
	defaultFontFamily: "sans-serif",
	defaultTextAlign: "left",
	defaultColorMode: "color",
	defaultCodeTheme: "vscode-light",
	defaultCodeBg: "transparent",
	themes: {
		dark: { label: "Dark", icon: "moon", mermaidTheme: "dark" },
		light: { label: "Light", icon: "sun", mermaidTheme: "default" },
		sepia: { label: "Sepia / Paper", icon: "scroll", mermaidTheme: "neutral" },
		paper: { label: "Paper & Ink", icon: "edit", mermaidTheme: "default" },
		midnight: { label: "Midnight", icon: "sparkles", mermaidTheme: "dark" }
	},
	fontFamilies: {
		"sans-serif": "Sans-Serif",
		serif: "Serif (Book)",
		monospace: "Monospace (Code)"
	},
	textAlignments: {
		left: "Left",
		justify: "Justify",
		center: "Center",
		right: "Right"
	},
	codeThemes: {
		"vscode-light": "VS Code Light",
		"github-light": "GitHub Light",
		notepadpp: "Notepad++",
		"vscode-dark": "VS Code Dark",
		"github-dark": "GitHub Dark"
	},
	codeBackgrounds: {
		transparent: "BG: Transparent",
		"soft-light": "BG: Soft Light",
		white: "BG: White",
		"vscode-dark": "BG: VS Code Dark",
		"github-dark": "BG: GitHub Dark"
	},
	fontSize: {
		defaultPct: 100,
		minPct: 75,
		maxPct: 150,
		step: 5,
		basePx: 16
	},
	diagram: {
		minScale: 0.1,
		maxScale: 5.0,
		step: 0.15,
		fitMin: 0.15,
		fitMax: 1.0,
		viewportPadding: 40
	},
	katexDelimiters: [
		{ left: "$$", right: "$$", display: true },
		{ left: "$", right: "$", display: false }
	],
	storage: {
		theme: "mdviewer_theme",
		fontFamily: "mdviewer_font_family",
		fontSizePct: "mdviewer_font_size_pct",
		textAlign: "mdviewer_text_align",
		colorMode: "mdviewer_color_mode",
		codeTheme: "mdviewer_code_theme",
		codeBg: "mdviewer_code_bg",
		codeBlockOverrides: "mdviewer_code_block_overrides",
		diagramLayouts: "mdviewer_diagram_layouts",
		diagramLayoutMode: "mdviewer_diagram_layout_mode",
		lastDocTitle: "mdviewer_last_doc_title",
		lastDocContent: "mdviewer_last_doc_content",
		lastFiles: "mdviewer_last_files",
		lastActiveIdx: "mdviewer_last_active_idx",
		lastScrollTop: "mdviewer_last_scroll_top",
		maxDocBytes: 2500000
	}
});
