
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const modules = path.join(root, "node_modules");
const output = path.join(root, "app", "lib");

function copyFile(source, destination) {
    const src = path.join(modules, source);
    const dest = path.join(output, destination);

    if (!fs.existsSync(src)) {
        throw new Error(`Missing vendor file: ${src}`);
    }

    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);

    console.log(`Copied: ${destination}`);
}

function copyDirectory(source, destination) {
    const src = path.join(modules, source);
    const dest = path.join(output, destination);

    if (!fs.existsSync(src)) {
        throw new Error(`Missing vendor directory: ${src}`);
    }

    fs.cpSync(src, dest, {
        recursive: true,
        force: true
    });

    console.log(`Copied directory: ${destination}`);
}

// Preserve existing app/lib files and directories
fs.mkdirSync(output, { recursive: true });

// Marked
copyFile(
    "marked/lib/marked.umd.js",
    "marked/marked.min.js"
);

// Marked Emoji
copyFile(
    "marked-emoji/lib/index.umd.js",
    "emoji/marked-emoji.min.js"
);

// Generate offline gemoji shortcode map (window.MDVGemojiMap)
const { gemoji } = await import("gemoji");
const gemojiMap = {};
for (const entry of gemoji) {
    if (!entry?.emoji || !Array.isArray(entry.names)) continue;
    for (const name of entry.names) {
        gemojiMap[name] = entry.emoji;
    }
}
const gemojiOut = path.join(output, "emoji", "gemoji-map.js");
fs.mkdirSync(path.dirname(gemojiOut), { recursive: true });
fs.writeFileSync(gemojiOut, `window.MDVGemojiMap = ${JSON.stringify(gemojiMap)};\n`, "utf-8");
console.log(`Generated: emoji/gemoji-map.js (${Object.keys(gemojiMap).length} shortcodes)`);

// Mermaid
copyFile(
    "mermaid/dist/mermaid.min.js",
    "mermaid/mermaid.min.js"
);

// KaTeX
copyFile(
    "katex/dist/katex.min.js",
    "katex/katex.min.js"
);

copyFile(
    "katex/dist/katex.min.css",
    "katex/katex.min.css"
);

copyFile(
    "katex/dist/contrib/auto-render.min.js",
    "katex/contrib/auto-render.min.js"
);

copyDirectory(
    "katex/dist/fonts",
    "katex/fonts"
);

// Highlight.js
copyFile(
    "@highlightjs/cdn-assets/highlight.min.js",
    "highlightjs/highlight.min.js"
);

copyFile(
    "@highlightjs/cdn-assets/styles/github-dark.min.css",
    "highlightjs/github-dark.min.css"
);

// Rough.js
copyFile(
    "roughjs/bundled/rough.js",
    "roughjs/rough.js"
);

console.log("\nVendor libraries synchronized successfully.");
