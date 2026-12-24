import { LocalAssetResolver } from "./core/asset-resolver.js";
import { MDVDomUtils } from "./core/dom-utils.js";
import { I18n } from "./core/i18n.js";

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

		this.btnRefreshFolder = document.getElementById("btn-refresh-folder");
		const updateRefreshVisibility = () => {
			if (!this.btnRefreshFolder) return;
			const hasAndroidFolder = Boolean(window.AndroidFileBridge?.hasSavedFolder?.());
			this.btnRefreshFolder.hidden = !hasAndroidFolder;
		};
		updateRefreshVisibility();

		btnOpenFolder?.addEventListener("click", () => {
			if (window.AndroidFileBridge?.openFolderPicker?.()) {
				return;
			}
			universalFolderInput?.click();
		});
		this.btnRefreshFolder?.addEventListener("click", () => {
			if (window.AndroidFileBridge?.refreshSavedFolder?.()) {
				MDVDomUtils.showToast(I18n.t("files.refreshingFolder"));
			}
		});
		universalFolderInput?.addEventListener("change", (e) => {
			const allFiles = Array.from(e.target.files);
			e.target.value = "";
			const mdFiles = this.filterMarkdownFiles(allFiles);
			if (mdFiles.length > 0) this.loadFilesIntoList(mdFiles, `Opened Folder (${mdFiles.length})`, allFiles);
			else MDVDomUtils.showToast(I18n.t("files.noSupportedFound"));
		});

		window.addEventListener("mdviewer:open-external-folder", (e) => {
			const { folderName, files } = e.detail || {};
			if (!Array.isArray(files)) return;
			updateRefreshVisibility();
			if (files.length === 0) {
				MDVDomUtils.showToast(I18n.t("files.folderEmpty", { folder: folderName || "Folder" }));
				return;
			}
			const entries = files
				.map((f) => {
					let content = f.content;
					if (f.isBase64 && typeof content === "string") {
						content = MDVDomUtils.base64ToUint8Array(content);
					}
					return { name: f.name, fileName: f.name, content };
				})
				.sort((a, b) => a.name.localeCompare(b.name));
			this.assetResolver.clear();
			this.categoryTitle = `${folderName || "Folder"} (${entries.length})`;
			this.renderEntries(entries, this.categoryTitle, 0, true);
			void this.cacheEntriesForStorage(entries);
			MDVDomUtils.showToast(I18n.t("files.folderLoaded", { count: entries.length, folder: folderName || "Folder" }));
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
				types: [
					{
						description: "Supported Documents, PDF, Diagram & Code Files",
						accept: {
							"text/plain": this.config.acceptedExtensions.filter((e) => e !== ".pdf"),
							"application/pdf": [".pdf"]
						}
					}
				]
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
		this.categoryTitle = categoryTitle || "Workspace";
		this.activeIndex = activeIdx;
		if (!this.navList) return;
		if (entries.length === 0) {
			this.navList.innerHTML = this.defaultNavHtml || "";
			return;
		}
		this.navList.innerHTML = "";

		const category = document.createElement("div");
		category.className = "nav-category";
		category.textContent = this.categoryTitle;
		this.navList.appendChild(category);

		entries.forEach((entry, index) => {
			const btn = document.createElement("button");
			btn.className = "nav-item";
			btn.title = entry.name;
			if (index === activeIdx) btn.classList.add("active");

			const iconSpan = document.createElement("span");
			const isPdf = (entry.fileName || entry.name || "").toLowerCase().endsWith(".pdf");
			iconSpan.className = `icon mdv-icon ${isPdf ? "mdv-icon--file-pdf" : "mdv-icon--file-text"}`;
			iconSpan.setAttribute("aria-hidden", "true");

			const labelSpan = document.createElement("span");
			labelSpan.className = "label";
			labelSpan.textContent = entry.name;

			const removeBtn = document.createElement("span");
			removeBtn.className = "nav-item-remove mdv-icon mdv-icon--close";
			removeBtn.role = "button";
			removeBtn.tabIndex = 0;
			removeBtn.title = I18n.t("files.removeTitle");
			removeBtn.setAttribute("aria-label", `Remove ${entry.name} from list`);
			removeBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.removeEntry(index);
			});

			btn.append(iconSpan, labelSpan, removeBtn);
			btn.addEventListener("click", () => {
				this.activeIndex = index;
				this.navList.querySelectorAll(".nav-item").forEach((el) => el.classList.remove("active"));
				btn.classList.add("active");
				if (typeof entry.content === "string" || entry.content instanceof Uint8Array) {
					this.onFileSelect(entry.fileName || entry.name, entry.content, index);
				} else if (entry.file) {
					this.readAndNotify(entry.file, index);
				}
			});

			this.navList.appendChild(btn);
			if (autoOpen && index === activeIdx) btn.click();
		});
	}

	removeEntry(index) {
		if (index < 0 || index >= this.entries.length) return;
		const removed = this.entries[index];
		const nextEntries = this.entries.filter((_, i) => i !== index);
		let nextActive = this.activeIndex;
		if (index < this.activeIndex) {
			nextActive = Math.max(0, this.activeIndex - 1);
		} else if (index === this.activeIndex) {
			nextActive = Math.min(index, nextEntries.length - 1);
		}
		const baseTitle = (this.categoryTitle || "Workspace").replace(/\s*\(\d+\)\s*$/, "");
		const nextTitle = nextEntries.length > 0 ? `${baseTitle} (${nextEntries.length})` : "Workspace";
		this.renderEntries(nextEntries, nextTitle, Math.max(0, nextActive), index === this.activeIndex && nextEntries.length > 0);
		if (nextEntries.length === 0) {
			try {
				localStorage.removeItem(this.config.storage?.lastFiles);
			} catch {}
		} else {
			this.syncCachedEntries();
		}
		MDVDomUtils.showToast(I18n.t("files.removedFromList", { name: removed.name }));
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
				const isPdf = (entry.fileName || entry.name || "").toLowerCase().endsWith(".pdf");
				if (isPdf || entry.content instanceof Uint8Array) continue;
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
		if (file.name.toLowerCase().endsWith(".pdf")) {
			file.arrayBuffer().then((buf) => {
				const bytes = new Uint8Array(buf);
				if (this.entries[index]) this.entries[index].content = bytes;
				this.onFileSelect(file.name, bytes, index);
			});
			return;
		}
		const reader = new FileReader();
		reader.onload = (evt) => {
			if (this.entries[index]) this.entries[index].content = evt.target.result;
			this.onFileSelect(file.name, evt.target.result, index);
		};
		reader.readAsText(file);
	}
}
