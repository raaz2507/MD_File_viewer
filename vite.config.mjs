import { defineConfig } from "vite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Generates an ES module mapping GitHub emoji shortcodes to Unicode emoji
 * directly from the `gemoji` devDependency (zero duplicated vendor files).
 */
function virtualGemojiMapPlugin() {
	const virtualId = "virtual:gemoji-map";
	const resolvedId = `\0${virtualId}`;

	return {
		name: "virtual-gemoji-map",
		resolveId(id) {
			if (id === virtualId) return resolvedId;
		},
		async load(id) {
			if (id !== resolvedId) return;
			const { gemoji } = await import("gemoji");
			const map = {};
			for (const entry of gemoji) {
				if (!entry?.emoji || !Array.isArray(entry.names)) continue;
				for (const name of entry.names) {
					map[name] = entry.emoji;
				}
			}
			return `export default ${JSON.stringify(map)};`;
		}
	};
}

/**
 * Strips legacy .woff and .ttf fallbacks from katex.min.css so only compact
 * .woff2 font files are emitted into the production bundle.
 */
function katexWoff2OnlyPlugin() {
	return {
		name: "katex-woff2-only",
		enforce: "pre",
		transform(code, id) {
			if (!id.replace(/\\/g, "/").includes("katex/dist/katex.min.css")) return;
			const transformed = code.replace(
				/src:([^;}]+)/g,
				(_match, srcList) => {
					const woff2Only = srcList
						.split(",")
						.map((part) => part.trim())
						.filter((part) => part.includes(".woff2"));
					return woff2Only.length > 0 ? `src:${woff2Only.join(",")}` : _match;
				}
			);
			return { code: transformed, map: null };
		}
	};
}

/**
 * Serves and bundles README.md for the in-app documentation view.
 */
function readmeAssetPlugin() {
	return {
		name: "readme-asset",
		configureServer(server) {
			server.middlewares.use("/README.md", (_req, res, next) => {
				const readmePath = path.resolve(__dirname, "README.md");
				if (fs.existsSync(readmePath)) {
					res.setHeader("Content-Type", "text/markdown; charset=utf-8");
					res.end(fs.readFileSync(readmePath, "utf-8"));
					return;
				}
				next();
			});
		},
		writeBundle() {
			const readmeSrc = path.resolve(__dirname, "README.md");
			const readmeDest = path.resolve(__dirname, "www", "README.md");
			if (fs.existsSync(readmeSrc)) {
				fs.copyFileSync(readmeSrc, readmeDest);
			}
		}
	};
}

export default defineConfig({
	root: "app",
	base: "./",
	publicDir: "public",
	plugins: [virtualGemojiMapPlugin(), katexWoff2OnlyPlugin(), readmeAssetPlugin()],
	server: {
		port: 5173,
		open: false
	},
	build: {
		outDir: "../www",
		emptyOutDir: true
	},
	worker: {
		format: "es"
	}
});
