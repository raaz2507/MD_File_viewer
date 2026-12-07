/**
 * Handles local Markdown file/folder picking, drag-and-drop, and panel file list (SRP).
 */
class FileNavigationManager {
	constructor(config, onFileSelect) {
		this.config = config;
		this.onFileSelect = onFileSelect;
	}

	init(elements) {
		this.navList = elements.navList;
		this.defaultNavHtml = this.navList ? this.navList.innerHTML : "";
		const { btnOpenExternal, universalFileInput, btnOpenFolder, universalFolderInput } = elements;

		btnOpenExternal?.addEventListener("click", () => universalFileInput?.click());
		universalFileInput?.addEventListener("change", (e) => {
			const files = this.filterMarkdownFiles(Array.from(e.target.files));
			e.target.value = "";
			if (files.length > 0) this.loadFilesIntoList(files, `Opened Files (${files.length})`);
		});

		btnOpenFolder?.addEventListener("click", () => universalFolderInput?.click());
		universalFolderInput?.addEventListener("change", (e) => {
			const files = this.filterMarkdownFiles(Array.from(e.target.files));
			e.target.value = "";
			if (files.length > 0) this.loadFilesIntoList(files, `Opened Folder (${files.length})`);
			else alert("No Markdown (.md) files found in the selected folder.");
		});

		window.addEventListener("dragover", (e) => e.preventDefault());
		window.addEventListener("drop", (e) => {
			e.preventDefault();
			const files = this.filterMarkdownFiles(Array.from(e.dataTransfer.files));
			if (files.length > 0) this.loadFilesIntoList(files, `Dropped Files (${files.length})`);
		});
	}

	filterMarkdownFiles(files) {
		return files
			.filter((f) => this.config.acceptedExtensions.some((ext) => f.name.toLowerCase().endsWith(ext)))
			.sort((a, b) => a.name.localeCompare(b.name));
	}

	loadFilesIntoList(files, categoryTitle) {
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

	async cacheEntriesForStorage(entries) {
		const storage = this.config.storage;
		if (!storage?.lastFiles) return;
		try {
			const serialized = [];
			let totalBytes = 0;
			for (const entry of entries) {
				const text = await entry.file.text();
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
		if (this.navList) {
			this.navList.innerHTML = this.defaultNavHtml || "";
		}
	}

	readAndNotify(file, index = 0) {
		const reader = new FileReader();
		reader.onload = (evt) => this.onFileSelect(file.name, evt.target.result, index);
		reader.readAsText(file);
	}
}
window.FileNavigationManager = FileNavigationManager;
