/**
 * Central configuration for Universal MD Reader (Zero Hardcoding).
 */
window.MDViewerConfig = Object.freeze({
	appName: "Universal MD Reader",
	acceptedExtensions: [".md", ".markdown", ".txt"],
	defaultTheme: "dark",
	defaultFontFamily: "sans-serif",
	themes: {
		dark: { label: "🌙 Dark", short: "🌙", mermaidTheme: "dark" },
		light: { label: "☀️ Light", short: "☀️", mermaidTheme: "default" },
		sepia: { label: "📜 Sepia / Paper", short: "📜", mermaidTheme: "neutral" },
		midnight: { label: "🌌 Midnight", short: "🌌", mermaidTheme: "dark" }
	},
	fontFamilies: {
		"sans-serif": "Sans-Serif",
		serif: "Serif (Book)",
		monospace: "Monospace (Code)"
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
		lastDocTitle: "mdviewer_last_doc_title",
		lastDocContent: "mdviewer_last_doc_content",
		lastFiles: "mdviewer_last_files",
		lastActiveIdx: "mdviewer_last_active_idx",
		lastScrollTop: "mdviewer_last_scroll_top",
		maxDocBytes: 2500000
	}
});
