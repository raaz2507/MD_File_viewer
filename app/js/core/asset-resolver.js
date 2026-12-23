/**
 * Resolves local image Blob URLs for opened/dropped folders (SRP).
 */
export class LocalAssetResolver {
	constructor() {
		this.imageUrlMap = new Map();
		this.imageBasenameMap = new Map();
		this.objectUrls = [];
	}

	clear() {
		this.objectUrls.forEach((url) => URL.revokeObjectURL(url));
		this.objectUrls = [];
		this.imageUrlMap.clear();
		this.imageBasenameMap.clear();
	}

	registerFiles(allFiles) {
		this.clear();
		const imgExts = [".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".bmp", ".ico"];
		allFiles.forEach((file) => {
			const lower = file.name.toLowerCase();
			if (!imgExts.some((ext) => lower.endsWith(ext))) return;
			const url = URL.createObjectURL(file);
			this.objectUrls.push(url);
			const relPath = (file.webkitRelativePath || file.name).replace(/\\/g, "/");
			this.imageUrlMap.set(relPath, url);
			this.imageUrlMap.set(relPath.toLowerCase(), url);
			this.imageBasenameMap.set(file.name.toLowerCase(), url);
		});
	}

	resolve(rawSrc, activeEntryName = "") {
		if (!rawSrc || /^(?:https?:|data:|blob:|file:)/i.test(rawSrc)) return rawSrc;
		let clean = rawSrc.split(/[?#]/)[0].replace(/\\/g, "/").replace(/^\.\//, "");
		try {
			clean = decodeURIComponent(clean);
		} catch {
			// Keep raw path if malformed URI encoding.
		}

		const activePath = (activeEntryName || "").replace(/\\/g, "/");
		const baseDir = activePath.includes("/") ? activePath.slice(0, activePath.lastIndexOf("/") + 1) : "";
		const candidates = [
			baseDir ? baseDir + clean : clean,
			clean,
			clean.replace(/^(\.\.\/)+/, "")
		];
		for (const candidate of candidates) {
			const hit = this.imageUrlMap.get(candidate) || this.imageUrlMap.get(candidate.toLowerCase());
			if (hit) return hit;
		}
		const baseName = clean.split("/").pop()?.toLowerCase();
		if (baseName && this.imageBasenameMap.has(baseName)) {
			return this.imageBasenameMap.get(baseName);
		}
		return rawSrc;
	}
}
