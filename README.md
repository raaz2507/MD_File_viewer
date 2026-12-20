# 📄 Universal Markdown & Diagram Reader

<div align="center">

![Version](https://img.shields.io/badge/version-2.0-6366f1?style=for-the-badge)
![Pure Vanilla JS](https://img.shields.io/badge/JavaScript-ES6%20OOP-f7df1e?style=for-the-badge&logo=javascript&logoColor=black)
![Mermaid v11](https://img.shields.io/badge/Mermaid-v11-ff3670?style=for-the-badge&logo=mermaid&logoColor=white)
![KaTeX](https://img.shields.io/badge/KaTeX-Math-008080?style=for-the-badge)
![Zero Build](https://img.shields.io/badge/Build-None%20Required-10b981?style=for-the-badge)

**A modern, 2.5D translucent glassmorphic Markdown, Mermaid Diagram & LaTeX Math reader — works offline (`file://`) and online.**

### 🌐 Live Demo: [https://raaz2507.github.io/MD_File_viewer/](https://raaz2507.github.io/MD_File_viewer/)

</div>

---

## ✨ Key Features

- **📝 Full Markdown + Syntax Highlighting:** Powered by `marked.js` and `highlight.js` with a one-click **`📋 Copy`** button on every code block.
- **📊 Interactive Mermaid v11 Diagrams:**
  - `Ctrl + Wheel` zoom in normal view, **direct Mouse Wheel** zoom in Fullscreen (`10%` – `500%`).
  - **Drag-to-Pan** with smart boundary clamping so diagrams never get lost off-screen.
  - **`1:1`** actual size, **Fit to Screen**, **Fullscreen** (frameless glass overlay + bottom floating controls + animated `✕` close), and **`⬇ SVG` / `⬇ PNG`** export.
- **🧮 LaTeX Math Rendering:** Inline (`$...$`) and block (`$$...$$`) equations via **KaTeX**.
- **🎨 4 Built-in Themes & 2.5D Glass UI:**
  - Sliding pill theme switcher (**🌙 Dark**, **☀️ Light**, **📜 Sepia**, **🌌 Midnight**).
  - Font family selector (`Sans-Serif`, `Serif`, `Monospace`) & percentage font-scale slider (`75%–150%` with `100%` reset).
- **📑 Right-Side Vertical Rail (`📂 Files` & `📑 Index`):**
  - Open single/multiple `.md` files, entire folders, or drag & drop files anywhere.
  - Auto-generated **Document Index (TOC)** for `H1–H3` headings with smooth scroll.
- **💾 Smart `localStorage` Persistence & Reading Tools:**
  - Remembers your Theme, Font Family, Font Size, last opened workspace files (up to `2.5 MB`), and scroll position—with a **`🗑️ Clear`** button to reset.
  - Circular **`⬆ %`** Back-to-Top progress button, **A4/A5/Letter Print**, and **direct vector PDF export** in the desktop app.

---

## 🖥️ Desktop App (Direct PDF)

The same viewer also runs as an **Electron** desktop app. In desktop mode the Print Setup sheet gets a **`⬇️ Download PDF`** button that writes a vector PDF **without opening any print dialog**. Paper size, orientation, margins and font size come straight from the sheet, so browser print settings (Firefox/Chrome "Margins = None", etc.) cannot break the output.

```bash
npm install      # one time — downloads Electron
npm start        # launch the desktop app
```

- Text, KaTeX math and Mermaid diagrams stay **vector / selectable** — no screenshots, no `html2canvas`.
- **Ink-saver B&W** is the default; **Color** mode keeps accents.
- The web version (GitHub Pages) keeps using the normal browser print dialog.

---

## 🎯 Use Cases

1. **🎓 Students & Researchers:** Reading academic synopses, project reports, and notes containing complex **ER diagrams, flowcharts, and LaTeX math formulas**.
2. **👨‍💻 Developers & Architects:** Previewing `README.md`, API docs, and system architecture diagrams locally without running a dev server.
3. **✍️ Technical Writers:** Checking how GitHub-style callouts (`[!NOTE]`, `[!TIP]`, `[!WARNING]`), tables, and code blocks look before publishing, or exporting clean **A4 PDFs** and **PNG/SVG diagrams**.

---

## 🚫 Limitations (Kya Nahi Kar Sakta)

- **Read-Only Viewer:** You cannot edit or save changes back to `.md` files on disk (browser security restricts direct local file writing).
- **Client-Side Only:** No cloud sync, user accounts, or backend database.
- **`localStorage` Size Cap:** Workspace caching supports up to **2.5 MB** total; larger folders still open and render normally, but won't be cached across page reloads.
- **Diagram Node Moving (`✋ Move`):** Experimental and intended for basic flowcharts; complex diagrams (ER crow's-foot markers, sequence, Gantt, multi-edge loops) are best viewed in default Mermaid layout.

---

## 🧩 Modular Architecture (DRY & SRP)

- **JavaScript (`js/`):**
  - `js/core/` — Shared `localStorage` & DOM/modal utilities (`storage-utils.js`, `dom-utils.js`).
  - `js/diagram/` — `mermaid-renderer.js`, `sketch-styler.js`, `diagram-viewport.js`, `diagram-node-mover.js`, `diagram-layout-store.js`, `diagram-exporter.js` (coordinated by `diagram-engine.js`).
  - `js/print/` — `a4-paginator.js`, `print-settings.js` (coordinated by `print-manager.js`).
  - `js/markdown/` — `code-block-enhancer.js`, `toc-builder.js` (coordinated by `markdown-enhancer.js`).
- **CSS (`css/`):** Layered via `@layer` in `viewer.css` across `tokens/`, `header/`, `markdown/`, `diagram/`, `print/`, and `components/`.

---

## 🚀 Future Scope

- **🔍 In-Document Search (`Ctrl + F`):** Quick keyword/tag finder with match highlighting and next/prev jump.
- **✏️ Split-Pane Live Editor:** Optional side-by-side Markdown editor with instant preview and `.md` download.
- **📱 PWA Offline Support:** Service Worker caching so all CDN libraries work 100% offline.
- **🎨 Custom Theme Builder:** Allow users to save their own accent & glass colors.

---

<div align="center">
Made with ❤️ for clean reading · <a href="https://raaz2507.github.io/MD_File_viewer/">Try Live Demo</a>
</div>
