# 📄 Mera Markdown Reader

<div align="center">

![Version](https://img.shields.io/badge/version-2.0-6366f1?style=for-the-badge)
![Pure Vanilla JS](https://img.shields.io/badge/JavaScript-ES6%20Modules-f7df1e?style=for-the-badge&logo=javascript&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646cff?style=for-the-badge&logo=vite&logoColor=white)
![Mermaid v13](https://img.shields.io/badge/Mermaid-v13-ff3670?style=for-the-badge&logo=mermaid&logoColor=white)
![KaTeX](https://img.shields.io/badge/KaTeX-Math-008080?style=for-the-badge)
![PWA Ready](https://img.shields.io/badge/PWA-Ready-10b981?style=for-the-badge)
![Android Capacitor](https://img.shields.io/badge/Android-Capacitor%209-3ddc84?style=for-the-badge&logo=android&logoColor=white)

**A modern, universal Markdown, PDF, Code, Mermaid Diagram & LaTeX Math reader — works offline, as an installable PWA, and as a native Android app.**

### 🌐 Live Demo: [https://raaz2507.github.io/MD_File_viewer/](https://raaz2507.github.io/MD_File_viewer/)
### 📱 Android APK (Pre-release `v0.0.1`): [Download from GitHub Releases](https://github.com/raaz2507/MD_File_viewer/releases/tag/mera_markdown_reader)
### 🧪 Test Suite: [testing/testing.md](testing/testing.md)
### 🔒 Privacy Policy: [https://sites.google.com/view/mdfileviewer-privacy/home](https://sites.google.com/view/mdfileviewer-privacy/home)

</div>

---

## ✨ Key Features

### 📚 Universal Multi-Format Reader
- **Markdown & Text:** `.md`, `.markdown`, `.txt`, `.log` with YAML Frontmatter cards, Footnotes (`[^1]`), `==Highlight==`, offline Emoji shortcodes (`:rocket:`), GitHub-style Callouts (`[!NOTE]`, `[!TIP]`, `[!WARNING]`, `[!IMPORTANT]`, `[!CAUTION]`), `<kbd>` & `<details>`, and **Soft Breaks** (`marked.breaks`) toggle.
- **Built-in PDF Viewer:** Powered by `pdfjs-dist` with Zoom In/Out, Fit Width, page indicator, and **Dark-Mode Invert** toggle.
- **Code & Structured Data Viewer:** Supports `.json`, `.csv`, `.tsv`, `.yaml`, `.yml`, `.xml`, `.html`, `.css`, `.js`, `.ts`, `.py`, `.sql`, `.sh`, `.ps1`, `.bat`, `.java`, `.kt`, `.c`, `.cpp`, `.go`, `.rs`, `.ini`, `.conf`, plus `.mmd` / `.mermaid` files—with enhanced **JSON / CSV table** views and file meta bar.
- **Multiple Ways to Open:** Pick single/multiple **Files**, entire **Folders**, **Drag & Drop** anywhere, open directly from a **URL** (GitHub / Raw / MD / Code / PDF), or browse via the **Android Document Library**.

### 📊 Interactive Mermaid v13 + RoughJS Diagrams
- **Global & Per-Diagram Controls:** Override styles individually (`Auto`, `Pastel`, `Neo`, `Redux`, `Color`, `Classic`, `Forest`, `Neutral`, `Sketch` with RoughJS roughness control), **Curve**, **Direction** (`TD`/`LR`/`BT`/`RL`), **Spacing**, **Font Size**, **Sequence Step Numbers**, **Bottom Actors**, **Sync Font**, and **HTML Labels**.
- **Interactive Viewport:** `Ctrl + Wheel` zoom in normal view, direct Mouse Wheel zoom in Fullscreen (`10%–500%`), **Drag-to-Pan**, **`1:1`**, **Fit**, **MS Word-style Drag-to-Resize**, and **Open in Draw.io**.
- **Layout & Export:** Experimental **Node Moving (`✋ Move`)**, `Default | Custom` layout mode toggle, **Export / Import Diagram Layouts (`.json`)**, **`⬇ SVG` / `⬇ PNG`** export, and a **Diagram Status Panel** for readability & rotation checks.
- **Secure Rendering:** Configured with Mermaid `securityLevel: "strict"`.

### 💻 Advanced Code Block Controls
- **Syntax Themes & Backgrounds:** `VS Code Light`, `GitHub Light`, `Notepad++`, `VS Code Dark`, `GitHub Dark`, plus custom background presets (`Transparent`, `Soft Light`, `White`, `VS Code Dark`, `GitHub Dark`).
- **Line Numbers & Styling:** Toggleable left-side gutter, **Start line number**, **Format** (`1,2,3`, `001,002`, `Auto Pad`), custom line-number color, **Zebra striping** with custom color, **Tab size (`2 | 4`)**, **Line Wrap**, **Copy** button, and per-block overrides.

### 🖼️ Interactive Image Viewer & 🧮 LaTeX Math
- **Image Viewer:** Zoom, Drag-to-Pan, Fit, `1:1`, Drag-to-Resize, Download, Fullscreen lightbox, relative local-folder image resolution, and clean broken-image warning cards.
- **KaTeX Math:** Inline (`$...$`) and block (`$$...$$`) equations with a **Currency `$` guard** so prices like `$5` don't break into math.

### 🎨 Themes, Typography & Localization (i18n)
- **4 Bundled Theme Packs:** **Classic Glass**, **Paper & Ink**, **Clay**, and **Retro 8-Bit** (with bundled `@fontsource` fonts: `Cabin Sketch`, `DynaPuff`, `Pixelify Sans` and custom Retro icons).
- **3 Color Modes:** `Auto`, `Light`, `Dark`.
- **Reading Controls:** Font family (`Sans-Serif`, `Serif`, `Monospace`), Font Scale slider (`75%–150%` with `100%` reset), **Text Alignment** (`Left`, `Center`, `Right`, `Justify`), and live **Color | B&W** document toggle.
- **Multi-Language UI (`i18n`):** Built-in **English** and **Hindi** interface switcher.

### ✏️ Workspace, Editor & Reading Tools
- **3-Way Workspace (`View | Split | Edit`):** Live Markdown editor with formatting & insert toolbar, Find & Replace, Undo/Redo, Sync Scroll, Word Wrap, and `📄 New File`.
- **Interactive Checkboxes & Save (`Ctrl + S`):** Toggle task-list checkboxes and save directly via File System Access API (or `.md` download fallback).
- **Quick Toolbar:** In-document **Find (`Ctrl + F`)** with match counter & `Aa` case toggle, **Reading Stats pill** (words, min read, lines), **Document Index (TOC)** with Scrollspy, and circular **`⬆ %`** Back-to-Top button.
- **Mobile-Ready UX:** Collapsible mobile header chrome and a **Notched Floating-Orb Bottom Dock** on small screens.

### 🖨️ Visual A4 Sheet View & Print / PDF Export
- **Live `Web | A4` Mode Switcher:** Real-time DOM pagination with smart splitting for paragraphs, nested lists, tables, and code blocks, plus bookmark page tabs.
- **Print Panel:** Portrait/Landscape orientation, Margin presets (`15mm`, `8mm`, `22mm`, `Custom`), Color / B&W mode, Page Numbers toggle, and per-diagram **`-90°` / `+90°` Rotate** & **`🚫 Skip`** controls.
- **Readable A4 Tables:** High-contrast borders, header tint, and zebra striping across Light, Dark, Glass, and B&W modes.

### 🛡️ Security, PWA & Storage Controls
- **HTML Sanitization (`HtmlSanitizer`):** Strips `<script>`, `<style>`, `<link>`, `<iframe>`, `<object>`, `<embed>`, `<applet>`, `<base>`, `<meta>`, inline `on*` handlers, and `javascript:` / `vbscript:` URLs so untrusted `.md` files cannot inject scripts or break app CSS/print layout.
- **PWA Offline Support:** Installable web app with Service Worker (`sw.js`) caching and `manifest.webmanifest`.
- **Danger Zone Panel:** Shows `localStorage` usage summary with one-click **Clear Current Doc**, **Clear All Docs & Folders**, **Reset Global Prefs**, and **Factory Reset App**.

---

## 🛠️ Development, Build & Android App

```bash
npm install            # Install dependencies
npm run dev            # Start Vite dev server
npm run build          # Sync vendors (app/lib) and build production bundle into www/
npm run preview        # Preview the production build locally
```

### Android (Capacitor 9 — `com.raaz.mdfileviewer`)
- **Pre-release APK (`v0.0.1`):** [Download from GitHub Releases](https://github.com/raaz2507/MD_File_viewer/releases/tag/mera_markdown_reader)
- Native file associations (`content://` & `file://`) for `.md`, `.markdown`, `.mmd`, `.txt`, `.json`, `.csv`, `.yaml`, `.pdf`, etc.
- Release signing reads credentials automatically from gitignored `android/keystore.properties` (never committed to git).

```bash
npm run android:sync    # Build www/ and sync assets into android/
npm run android:build   # Build debug & release APKs
npm run android:bundle  # Sync, clean, and build Play Store release .aab
```

> **Note:** Keep your `.jks` / `.keystore` and `android/keystore.properties` private and never commit them to version control.

---

## 🚫 Limitations

- **Browser File Overwrite:** Direct in-place saving uses the File System Access API in Chromium browsers; otherwise **`💾 Save`** downloads the updated `.md` file.
- **Local Folder Images:** Open the parent folder via **`📂 Folder`** to resolve relative `./images/...` assets.
- **Client-Side Only:** No user accounts, cloud sync, or backend database.
- **`localStorage` Size Cap:** Workspace caching supports up to **2.5 MB** total; larger folders still open normally without persistence.
- **Diagram Node Moving (`✋ Move`):** Experimental and best suited for basic flowcharts.

---

## 🧩 Project Architecture

- **`app/js/`:**
  - `main.js`, `app.js`, `config.js`, `file-manager.js`, `storage-manager.js`, `theme-manager.js`, `version-checker.js`
  - `core/` — `asset-resolver.js`, `dom-utils.js`, `format-gating.js`, `i18n.js`, `loading-status.js`, `markdown-utils.js`, `media-resizer.js`, `pan-zoom-viewport.js`, `storage-utils.js`, `theme-engine.js`
  - `diagram/` — `mermaid-renderer.js`, `sketch-styler.js`, `diagram-viewport.js`, `diagram-node-mover.js`, `diagram-layout-store.js`, `diagram-settings-controller.js`, `diagram-status-panel.js`, `diagram-exporter.js` (coordinated by `diagram-engine.js`)
  - `markdown/` — `html-sanitizer.js`, `markdown-preprocessor.js`, `code-block-enhancer.js`, `code-enhancements.js`, `toc-builder.js`, `image-viewer.js`, `pdf-viewer.js`, `task-list-editor.js`, `doc-search.js`, `document-formatter.js`, `live-editor.js` (coordinated by `markdown-enhancer.js`)
  - `print/` — `a4-paginator.js`, `print-settings.js` (coordinated by `print-manager.js`)
  - `ui/` — `android-gallery.js`, `custom-select.js`, `mobile-dock.js`, `panel-manager.js`
  - `i18n/` — `en/` and `hi/` JSON locale packs
- **`app/css/`:** Layered CSS (`@layer`) via `viewer.css` across `tokens/`, `header/`, `markdown/`, `diagram/`, `print/`, and `components/`.
- **`app/themes/`:** Bundled theme packs (`classic`, `paper`, `clay`, `retro-8bit`) + `manifest.json`.
- **`android/`:** Capacitor Android project.

---

<div align="center">
Made with ❤️ for clean reading · <a href="https://raaz2507.github.io/MD_File_viewer/">Try Live Demo</a> · <a href="https://sites.google.com/view/mdfileviewer-privacy/home">Privacy Policy</a>
</div>
