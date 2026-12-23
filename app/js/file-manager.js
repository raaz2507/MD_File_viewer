import { LocalAssetResolver } from "./core/asset-resolver.js";

/**
 * Handles local Markdown file/folder picking, drag-and-drop, panel file list,
 * and saving edited Markdown back to disk (SRP).
 */
export class FileNavigationManager {
	constructor(config, onFileSelect) {
		this.config = config;
		this.onFileSelect = onFileSelect;
		this.entries = [];
		this.activeIndex = 0;
		this.assetResolver = new LocalAssetResolver();
	}

	init(elements) {
		this.navList = elements.navList;
		this.defaultNavHtml = this.navList ? this.navList.innerHTML : "";
		const { btnOpenExternal, universalFileInput, btnOpenFolder, universalFolderInput } = elements;

		btnOpenExternal?.addEventListener("click", async () => {
			if (await this.tryOpenWithFilePicker()) return;
			universalFileInput?.click();
		});
		universalFileInput?.addEventListener("change", (e) => {
			const allFiles = Array.from(e.target.files);
			e.target.value = "";
			const mdFiles = this.filterMarkdownFiles(allFiles);
			if (mdFiles.length > 0) this.loadFilesIntoList(mdFiles, `Opened Files (${mdFiles.length})`, allFiles);
		});

		btnOpenFolder?.addEventListener("click", () => universalFolderInput?.click());
		universalFolderInput?.addEventListener("change", (e) => {
			const allFiles = Array.from(e.target.files);
			e.target.value = "";
			const mdFiles = this.filterMarkdownFiles(allFiles);
			if (mdFiles.length > 0) this.loadFilesIntoList(mdFiles, `Opened Folder (${mdFiles.length})`, allFiles);
			else alert("No Markdown (.md) files found in the selected folder.");
		});

		window.addEventListener("dragover", (e) => e.preventDefault());
		window.addEventListener("drop", (e) => {
			e.preventDefault();
			const allFiles = Array.from(e.dataTransfer.files);
			const mdFiles = this.filterMarkdownFiles(allFiles);
			if (mdFiles.length > 0) this.loadFilesIntoList(mdFiles, `Dropped Files (${mdFiles.length})`, allFiles);
		});
	}

	async tryOpenWithFilePicker() {
		if (typeof window.showOpenFilePicker !== "function") return false;
		try {
			const handles = await window.showOpenFilePicker({
				multiple: true,
				types: [{ description: "Markdown Files", accept: { "text/markdown": [".md", ".markdown", ".txt"] } }]
			});
			if (!handles || handles.length === 0) return true;
			const entries = [];
			for (const handle of handles) {
				const file = await handle.getFile();
				entries.push({ name: file.name, fileName: file.name, file, handle });
			}
			entries.sort((a, b) => a.name.localeCompare(b.name));
			this.assetResolver.clear();
			this.renderEntries(entries, `Opened Files (${entries.length})`, 0, true);
			void this.cacheEntriesForStorage(entries);
			return true;
		} catch (err) {
			return err?.name === "AbortError";
		}
	}

	filterMarkdownFiles(files) {
		return files
			.filter((f) => this.config.acceptedExtensions.some((ext) => f.name.toLowerCase().endsWith(ext)))
			.sort((a, b) => a.name.localeCompare(b.name));
	}

	resolveImageUrl(rawSrc) {
		const activeName = this.entries[this.activeIndex]?.name || "";
		return this.assetResolver.resolve(rawSrc, activeName);
	}

	loadFilesIntoList(files, categoryTitle, allFiles = files) {
		this.assetResolver.registerFiles(allFiles);
		const entries = files.map((file) => ({
			name: file.webkitRelativePath || file.name,
			fileName: file.name,
			file
		}));
		this.renderEntries(entries, categoryTitle, 0, true);
		void this.cacheEntriesForStorage(entries);
	}

	restoreEntries(entries, categoryTitle, activeIdx = 0) {
		this.renderEntries(entries, categoryTitle, activeIdx, false);
	}

	renderEntries(entries, categoryTitle, activeIdx = 0, autoOpen = true) {
		this.entries = entries;
		this.activeIndex = activeIdx;
		if (!this.navList || entries.length === 0) return;
		this.navList.innerHTML = "";

		const category = document.createElement("div");
		category.className = "nav-category";
		category.textContent = categoryTitle;
		this.navList.appendChild(category);

		entries.forEach((entry, index) => {
			const btn = document.createElement("button");
			btn.className = "nav-item";
			btn.title = entry.name;
			if (index === activeIdx) btn.classList.add("active");

			const iconSpan = document.createElement("span");
			iconSpan.className = "icon";
			iconSpan.textContent = "📄";

			const labelSpan = document.createElement("span");
			labelSpan.className = "label";
			labelSpan.textContent = entry.name;

			btn.append(iconSpan, labelSpan);
			btn.addEventListener("click", () => {
				this.activeIndex = index;
				this.navList.querySelectorAll(".nav-item").forEach((el) => el.classList.remove("active"));
				btn.classList.add("active");
				if (typeof entry.content === "string") {
					this.onFileSelect(entry.fileName || entry.name, entry.content, index);
				} else if (entry.file) {
					this.readAndNotify(entry.file, index);
				}
			});

			this.navList.appendChild(btn);
			if (autoOpen && index === activeIdx) btn.click();
		});
	}

	updateActiveContent(content) {
		const entry = this.entries[this.activeIndex];
		if (!entry) return;
		entry.content = content;
		this.syncCachedEntries();
	}

	syncCachedEntries() {
		const storage = this.config.storage;
		if (!storage?.lastFiles || this.entries.length === 0) return;
		try {
			if (!this.entries.every((e) => typeof e.content === "string")) return;
			const json = JSON.stringify(this.entries.map((e) => ({ name: e.name, fileName: e.fileName, content: e.content })));
			if (json.length <= storage.maxDocBytes) {
				localStorage.setItem(storage.lastFiles, json);
			}
		} catch {
			// Ignore storage quota errors.
		}
	}

	async saveActiveFile(fileName, content) {
		const activeEntry = this.entries[this.activeIndex];
		const handle = activeEntry?.handle;
		if (handle) {
			try {
				if (typeof handle.queryPermission === "function") {
					let perm = await handle.queryPermission({ mode: "readwrite" });
					if (perm !== "granted" && typeof handle.requestPermission === "function") {
						perm = await handle.requestPermission({ mode: "readwrite" });
					}
					if (perm !== "granted") throw new Error("Write permission denied");
				}
				const writable = await handle.createWritable();
				await writable.write(content);
				await writable.close();
				return { saved: true, method: "direct" };
			} catch (err) {
				if (err?.name === "AbortError") return { saved: false, cancelled: true };
			}
		}

		if (typeof window.showSaveFilePicker === "function") {
			try {
				const saveHandle = await window.showSaveFilePicker({
					suggestedName: fileName || "document.md",
					types: [{ description: "Markdown Files", accept: { "text/markdown": [".md", ".markdown", ".txt"] } }]
				});
				const writable = await saveHandle.createWritable();
				await writable.write(content);
				await writable.close();
				if (activeEntry) activeEntry.handle = saveHandle;
				return { saved: true, method: "picker" };
			} catch (err) {
				if (err?.name === "AbortError") return { saved: false, cancelled: true };
			}
		}

		const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = fileName || "document.md";
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		return { saved: true, method: "download" };
	}

	async cacheEntriesForStorage(entries) {
		const storage = this.config.storage;
		if (!storage?.lastFiles) return;
		try {
			const serialized = [];
			let totalBytes = 0;
			for (const entry of entries) {
				const text = typeof entry.content === "string" ? entry.content : await entry.file.text();
				totalBytes += text.length;
				if (totalBytes > storage.maxDocBytes) return;
				serialized.push({ name: entry.name, fileName: entry.fileName, content: text });
			}
			localStorage.setItem(storage.lastFiles, JSON.stringify(serialized));
		} catch {
			// Ignore storage quota or read errors.
		}
	}

	clearFiles() {
		this.entries = [];
		this.activeIndex = 0;
		this.assetResolver.clear();
		if (this.navList) {
			this.navList.innerHTML = this.defaultNavHtml || "";
		}
	}

	openByRelativePath(rawHref) {
		if (!rawHref || this.entries.length === 0) return false;
		let clean = rawHref.split(/[?#]/)[0].replace(/\\/g, "/").replace(/^\.\//, "");
		try {
			clean = decodeURIComponent(clean);
		} catch {}
		const activePath = (this.entries[this.activeIndex]?.name || "").replace(/\\/g, "/");
		const baseDir = activePath.includes("/") ? activePath.slice(0, activePath.lastIndexOf("/") + 1) : "";
		const candidates = [baseDir ? baseDir + clean : clean, clean, clean.replace(/^(\.\.\/)+/, "")].map((c) => c.toLowerCase());
		const baseName = clean.split("/").pop()?.toLowerCase();

		let matchIdx = this.entries.findIndex((entry) => candidates.includes((entry.name || "").replace(/\\/g, "/").toLowerCase()));
		if (matchIdx === -1 && baseName) {
			matchIdx = this.entries.findIndex((entry) => (entry.fileName || entry.name || "").toLowerCase() === baseName);
		}

		if (matchIdx !== -1) {
			const buttons = this.navList?.querySelectorAll(".nav-item");
			if (buttons?.[matchIdx]) {
				buttons[matchIdx].click();
				return true;
			}
		}

		alert(`"${clean}" is not loaded in the current workspace.\nUse 📂 Folder to open the parent folder containing linked files.`);
		return false;
	}

	readAndNotify(file, index = 0) {
		const reader = new FileReader();
		reader.onload = (evt) => {
			if (this.entries[index]) this.entries[index].content = evt.target.result;
			this.onFileSelect(file.name, evt.target.result, index);
		};
		reader.readAsText(file);
	}
}
