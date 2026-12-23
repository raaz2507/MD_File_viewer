/**
 * Shared localStorage and document-key helpers (DRY).
 */
export const MDVStorageUtils = Object.freeze({
	getItem(key, fallback = null) {
		if (!key) return fallback;
		try {
			const val = localStorage.getItem(key);
			return val !== null ? val : fallback;
		} catch {
			return fallback;
		}
	},

	setItem(key, value) {
		if (!key) return;
		try {
			localStorage.setItem(key, String(value));
		} catch {
			// Ignore storage quota or security restrictions.
		}
	},

	removeItem(key) {
		if (!key) return;
		try {
			localStorage.removeItem(key);
		} catch {
			// Ignore storage errors.
		}
	},

	getJson(key, fallback = {}) {
		if (!key) return fallback;
		try {
			const raw = localStorage.getItem(key);
			return raw ? JSON.parse(raw) : fallback;
		} catch {
			return fallback;
		}
	},

	setJson(key, value) {
		if (!key) return;
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch {
			// Ignore storage quota or security restrictions.
		}
	},

	getDocKey() {
		return document.getElementById("current-file-title")?.textContent?.trim() || "default";
	}
});
