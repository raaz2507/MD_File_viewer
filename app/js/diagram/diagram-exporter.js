import { MDVDomUtils } from "../core/dom-utils.js";

/**
 * Exports rendered Mermaid SVGs as clean SVG or high-DPI PNG files (SRP).
 */
export const DiagramExporter = Object.freeze({
	serializeCleanSvg(svg) {
		const clone = svg.cloneNode(true);
		clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
		clone.style.transform = "";
		return new XMLSerializer().serializeToString(clone);
	},

	exportSvg(svg) {
		const svgText = this.serializeCleanSvg(svg);
		MDVDomUtils.downloadBlob(svgText, "image/svg+xml;charset=utf-8", `diagram-${Date.now()}.svg`);
	},

	exportPng(svg, baseWidth, baseHeight) {
		const width = Math.ceil(baseWidth || svg.clientWidth || 800);
		const height = Math.ceil(baseHeight || svg.clientHeight || 600);
		const svgText = this.serializeCleanSvg(svg);
		const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;

		const img = new Image();
		img.onload = () => {
			const scale = 2;
			const canvas = document.createElement("canvas");
			canvas.width = width * scale;
			canvas.height = height * scale;
			const ctx = canvas.getContext("2d");
			if (!ctx) return;
			ctx.scale(scale, scale);
			ctx.drawImage(img, 0, 0, width, height);
			try {
				MDVDomUtils.triggerDownload(canvas.toDataURL("image/png"), `diagram-${Date.now()}.png`);
			} catch {
				this.exportSvg(svg);
			}
		};
		img.src = svgDataUrl;
	},

	async openInDrawio(diagramCode) {
		const code = (diagramCode || "").trim();
		if (!code) return "empty";
		const payload = JSON.stringify({ type: "mermaid", data: code });
		const url = `https://app.diagrams.net/?create=${encodeURIComponent(payload)}`;
		if (url.length <= 8000) {
			window.open(url, "_blank", "noopener,noreferrer");
			return "opened";
		}
		try {
			await navigator.clipboard.writeText(code);
		} catch {
			// Ignore clipboard errors.
		}
		window.open("https://app.diagrams.net/", "_blank", "noopener,noreferrer");
		return "copied";
	}
});
