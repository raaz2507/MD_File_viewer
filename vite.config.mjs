import { defineConfig } from "vite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Copies pre-built offline vendor libraries (app/lib) into dist/lib
 * so classic vendor scripts, KaTeX fonts, and versions.json remain intact.
 */
function copyVendorLibsPlugin() {
	return {
		name: "copy-vendor-libs",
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
			const src = path.resolve(__dirname, "app", "lib");
			const dest = path.resolve(__dirname, "www", "lib");

			if (fs.existsSync(src)) {
				fs.cpSync(src, dest, { recursive: true });
			}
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
	plugins: [copyVendorLibsPlugin()],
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
