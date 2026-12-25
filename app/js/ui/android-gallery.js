import { MDVDomUtils } from "../core/dom-utils.js";

const OPENED_HISTORY_KEY = "mdviewer_android_opened";

function formatShortDate(ms) {
	const n = Number(ms) || 0;
	if (!n) return "";
	try {
		return new Date(n).toLocaleDateString(undefined, { day: "2-digit", month: "short" });
	} catch {
		return "";
	}
}

function classifyFile(name = "") {
	const lower = name.toLowerCase();
	const dot = lower.lastIndexOf(".");
	const ext = dot >= 0 ? lower.slice(dot + 1) : "";
	if (ext === "pdf") return { group: "pdf", badge: "PDF", tone: "pdf" };
	if (ext === "md" || ext === "markdown" || ext === "txt" || ext === "log") {
		return { group: "md", badge: ext.toUpperCase() || "MD", tone: "md" };
	}
	if (ext === "json" || ext === "csv" || ext === "tsv" || ext === "yaml" || ext === "yml" || ext === "xml") {
		return { group: "data", badge: ext.toUpperCase(), tone: "data" };
	}
	return { group: "code", badge: (ext || "CODE").toUpperCase(), tone: "code" };
}

/**
 * Play-Store-safe Android Library / Gallery view for SAF recursive folders,
 * Folder-wise grouping, Type-wise filtering, and Recently Opened files.
 */
export class AndroidGalleryController {
	constructor() {
		this.items = [];
		this.folderName = "Library";
		this.viewMode = "all"; // "all" | "folders" | "opened"
		this.filter = "all";
		this.sort = "recent";
		this.search = "";
		this.isOpen = false;
	}

	isSupported() {
		return Boolean(window.AndroidFileBridge?.listSavedFolderMetadata);
	}

	init(triggerBtn) {
		if (!this.isSupported()) {
			if (triggerBtn) triggerBtn.hidden = true;
			return;
		}
		if (triggerBtn) {
			triggerBtn.hidden = false;
			triggerBtn.addEventListener("click", () => this.open());
		}

		this.buildModal();

		window.addEventListener("mdviewer:gallery-metadata", (e) => {
			const { folderName, items } = e.detail || {};
			this.folderName = folderName || "Library";
			this.items = Array.isArray(items) ? items : [];
			this.renderGrid();
		});

		window.addEventListener("mdviewer:open-external-folder", () => {
			if (this.isOpen) {
				window.AndroidFileBridge?.listSavedFolderMetadata?.();
			}
		});
	}

	loadOpenedHistory() {
		try {
			const raw = localStorage.getItem(OPENED_HISTORY_KEY);
			const parsed = raw ? JSON.parse(raw) : [];
			return Array.isArray(parsed) ? parsed : [];
		} catch {
			return [];
		}
	}

	recordOpenedItem(item) {
		if (!item?.uri) return;
		try {
			const list = this.loadOpenedHistory().filter((x) => x.uri !== item.uri);
			list.unshift({
				name: item.name,
				folder: item.folder || "",
				uri: item.uri,
				size: item.size || 0,
				lastModified: Date.now()
			});
			localStorage.setItem(OPENED_HISTORY_KEY, JSON.stringify(list.slice(0, 40)));
		} catch {}
	}

	buildModal() {
		if (this.modal) return;
		const modal = document.createElement("div");
		modal.id = "android-gallery-modal";
		modal.className = "android-gallery-modal";
		modal.hidden = true;
		modal.setAttribute("role", "dialog");
		modal.setAttribute("aria-modal", "true");
		modal.setAttribute("aria-label", "Android Document Library");

		modal.innerHTML = `
			<div class="android-gallery-shell">
				<div class="android-gallery-header">
					<div class="android-gallery-title-wrap">
						<h2>📚 <span class="android-gallery-folder">Library</span></h2>
						<span class="android-gallery-count">0 files</span>
					</div>
					<div class="android-gallery-header-actions">
						<button type="button" class="ag-btn ag-btn-folder" title="Select Android Folder">+ Folder</button>
						<button type="button" class="ag-btn ag-btn-refresh" title="Refresh Folder">🔄</button>
						<button type="button" class="ag-btn ag-btn-close" title="Close Library">✕</button>
					</div>
				</div>
				<div class="android-gallery-views" role="tablist" aria-label="Library View">
					<button type="button" class="ag-view-tab is-active" data-view="all">All Files</button>
					<button type="button" class="ag-view-tab" data-view="folders">Folders</button>
					<button type="button" class="ag-view-tab" data-view="opened">Opened</button>
				</div>
				<div class="android-gallery-toolbar">
					<input type="search" class="ag-search-input" placeholder="Search files..." aria-label="Search library files">
					<select class="ag-sort-select" aria-label="Sort library">
						<option value="recent">Recent</option>
						<option value="name">Name</option>
						<option value="size">Size</option>
					</select>
				</div>
				<div class="android-gallery-chips" role="tablist" aria-label="File Type Filter">
					<button type="button" class="ag-chip is-active" data-filter="all">All</button>
					<button type="button" class="ag-chip" data-filter="md">MD</button>
					<button type="button" class="ag-chip" data-filter="pdf">PDF</button>
					<button type="button" class="ag-chip" data-filter="code">Code</button>
					<button type="button" class="ag-chip" data-filter="data">JSON/CSV</button>
				</div>
				<div class="android-gallery-grid"></div>
			</div>
		`;

		document.body.appendChild(modal);
		this.modal = modal;
		this.folderEl = modal.querySelector(".android-gallery-folder");
		this.countEl = modal.querySelector(".android-gallery-count");
		this.gridEl = modal.querySelector(".android-gallery-grid");
		this.searchInput = modal.querySelector(".ag-search-input");
		this.sortSelect = modal.querySelector(".ag-sort-select");

		modal.querySelector(".ag-btn-close")?.addEventListener("click", () => this.close());
		modal.querySelector(".ag-btn-folder")?.addEventListener("click", () => {
			window.AndroidFileBridge?.openFolderPicker?.();
		});
		modal.querySelector(".ag-btn-refresh")?.addEventListener("click", () => {
			if (!window.AndroidFileBridge?.listSavedFolderMetadata?.()) {
				MDVDomUtils.showToast("Tap + Folder to choose a folder first");
			}
		});

		modal.querySelectorAll(".ag-view-tab").forEach((tab) => {
			tab.addEventListener("click", () => {
				this.viewMode = tab.dataset.view || "all";
				modal.querySelectorAll(".ag-view-tab").forEach((t) => t.classList.toggle("is-active", t === tab));
				this.renderGrid();
			});
		});

		this.searchInput?.addEventListener("input", (e) => {
			this.search = (e.target.value || "").trim().toLowerCase();
			this.renderGrid();
		});
		this.sortSelect?.addEventListener("change", (e) => {
			this.sort = e.target.value || "recent";
			this.renderGrid();
		});

		modal.querySelectorAll(".ag-chip").forEach((chip) => {
			chip.addEventListener("click", () => {
				this.filter = chip.dataset.filter || "all";
				modal.querySelectorAll(".ag-chip").forEach((c) => c.classList.toggle("is-active", c === chip));
				this.renderGrid();
			});
		});

		modal.addEventListener("click", (e) => {
			if (e.target === modal) this.close();
		});
	}

	open() {
		if (!this.modal) return;
		this.isOpen = true;
		this.modal.hidden = false;
		if (!window.AndroidFileBridge?.listSavedFolderMetadata?.()) {
			this.items = [];
			this.renderGrid();
		}
	}

	close() {
		if (!this.modal) return;
		this.isOpen = false;
		this.modal.hidden = true;
	}

	createCard(item) {
		const meta = classifyFile(item.name);
		const card = document.createElement("button");
		card.type = "button";
		card.className = `ag-card ag-card--${meta.tone}`;

		const badge = document.createElement("span");
		badge.className = "ag-card-badge";
		badge.textContent = meta.badge;

		const nameEl = document.createElement("div");
		nameEl.className = "ag-card-name";
		nameEl.textContent = item.name;
		nameEl.title = item.folder ? `${item.folder}/${item.name}` : item.name;

		const metaEl = document.createElement("div");
		metaEl.className = "ag-card-meta";
		const dateStr = formatShortDate(item.lastModified);
		const sizeStr = MDVDomUtils.formatBytes(item.size);
		metaEl.textContent = dateStr ? `${sizeStr} • ${dateStr}` : sizeStr;

		card.append(badge, nameEl, metaEl);
		card.addEventListener("click", () => {
			this.recordOpenedItem(item);
			this.close();
			window.AndroidFileBridge?.openDocumentUri?.(item.uri);
		});
		return card;
	}

	renderGrid() {
		if (!this.gridEl) return;
		if (this.folderEl) this.folderEl.textContent = this.viewMode === "opened" ? "Opened" : this.folderName;

		const source = this.viewMode === "opened" ? this.loadOpenedHistory() : this.items;
		const filtered = source
			.filter((item) => {
				const meta = classifyFile(item.name);
				if (this.filter !== "all" && meta.group !== this.filter) return false;
				if (this.search) {
					const hay = `${item.name} ${item.folder || ""}`.toLowerCase();
					if (!hay.includes(this.search)) return false;
				}
				return true;
			})
			.sort((a, b) => {
				if (this.sort === "name") return a.name.localeCompare(b.name);
				if (this.sort === "size") return (Number(b.size) || 0) - (Number(a.size) || 0);
				return (Number(b.lastModified) || 0) - (Number(a.lastModified) || 0);
			});

		if (this.countEl) this.countEl.textContent = `${filtered.length} files`;
		this.gridEl.innerHTML = "";

		if (filtered.length === 0) {
			const empty = document.createElement("div");
			empty.className = "android-gallery-empty";
			if (this.viewMode === "opened") {
				empty.textContent = "No recently opened files yet.";
			} else {
				empty.textContent = window.AndroidFileBridge?.hasSavedFolder?.()
					? "No matching files found in this folder."
					: "Tap + Folder above to link your Documents or Downloads folder.";
			}
			this.gridEl.appendChild(empty);
			return;
		}

		const frag = document.createDocumentFragment();
		if (this.viewMode === "folders") {
			const groups = new Map();
			filtered.forEach((item) => {
				const folder = item.folder || this.folderName || "Root";
				if (!groups.has(folder)) groups.set(folder, []);
				groups.get(folder).push(item);
			});

			Array.from(groups.keys())
				.sort((a, b) => a.localeCompare(b))
				.forEach((folder) => {
					const groupItems = groups.get(folder);
					const header = document.createElement("button");
					header.type = "button";
					header.className = "ag-folder-header";
					header.innerHTML = `<span>📁 ${folder}</span><span class="ag-folder-count">${groupItems.length}</span>`;

					const subGrid = document.createElement("div");
					subGrid.className = "ag-folder-subgrid";
					groupItems.forEach((item) => subGrid.appendChild(this.createCard(item)));

					header.addEventListener("click", () => {
						header.classList.toggle("is-collapsed");
						subGrid.hidden = header.classList.contains("is-collapsed");
					});

					frag.append(header, subGrid);
				});
		} else {
			filtered.forEach((item) => frag.appendChild(this.createCard(item)));
		}

		this.gridEl.appendChild(frag);
	}
}
