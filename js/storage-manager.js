/**
 * Manages localStorage persistence for documents, scroll state, and print preferences (SRP).
 */
class DocumentStorageManager {
	constructor(config) {
		this.storage = config.storage;
		this.printPrefsKey = "mdv_print_prefs";
	}

	saveLastDocument(fileName, content, fileIndex = 0) {
		if (!this.storage) return;
		try {
			if (content.length <= this.storage.maxDocBytes) {
				localStorage.setItem(this.storage.lastDocTitle, fileName);
				localStorage.setItem(this.storage.lastDocContent, content);
				localStorage.setItem(this.storage.lastActiveIdx, String(fileIndex));
			} else {
				localStorage.removeItem(this.storage.lastDocTitle);
				localStorage.removeItem(this.storage.lastDocContent);
			}
			localStorage.setItem(this.storage.lastScrollTop, "0");
		} catch {
			// Ignore storage quota or security restrictions.
		}
	}

	loadLastDocument() {
		if (!this.storage) return {};
		try {
			const savedFilesRaw = localStorage.getItem(this.storage.lastFiles);
			const parsedFiles = savedFilesRaw ? JSON.parse(savedFilesRaw) : null;
			return {
				parsedFiles: Array.isArray(parsedFiles) && parsedFiles.length > 0 ? parsedFiles : null,
				savedIdx: Number(localStorage.getItem(this.storage.lastActiveIdx) || "0"),
				savedContent: localStorage.getItem(this.storage.lastDocContent),
				savedTitle: localStorage.getItem(this.storage.lastDocTitle),
				savedScroll: Number(localStorage.getItem(this.storage.lastScrollTop) || "0")
			};
		} catch {
			return {};
		}
	}

	clearSavedDocument() {
		if (!this.storage) return;
		try {
			localStorage.removeItem(this.storage.lastDocTitle);
			localStorage.removeItem(this.storage.lastDocContent);
			localStorage.removeItem(this.storage.lastFiles);
			localStorage.removeItem(this.storage.lastActiveIdx);
			localStorage.removeItem(this.storage.lastScrollTop);
		} catch {
			// Ignore storage errors.
		}
	}

	saveScrollTop(scrollTop) {
		if (!this.storage?.lastScrollTop) return;
		try {
			localStorage.setItem(this.storage.lastScrollTop, String(scrollTop));
		} catch {
			// Ignore storage errors.
		}
	}

	savePrintPrefs(prefs) {
		try {
			localStorage.setItem(this.printPrefsKey, JSON.stringify(prefs));
		} catch {
			// Ignore storage errors.
		}
	}

	loadPrintPrefs() {
		try {
			return JSON.parse(localStorage.getItem(this.printPrefsKey) || "{}");
		} catch {
			return {};
		}
	}
}

window.DocumentStorageManager = DocumentStorageManager;
