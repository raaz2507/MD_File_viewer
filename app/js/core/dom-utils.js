/**
 * Shared DOM, select-population, download, and modal dialog helpers (DRY).
 */
export const MDVDomUtils = Object.freeze({
	formatBytes(bytes) {
		const n = Number(bytes) || 0;
		if (n < 1024) return `${n} B`;
		if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
		return `${(n / (1024 * 1024)).toFixed(2)} MB`;
	},

	populateSelect(selectEl, map, getLabel, selectedKey) {
		if (!selectEl || !map) return;
		selectEl.innerHTML = "";
		for (const [key, val] of Object.entries(map)) {
			const opt = document.createElement("option");
			opt.value = key;
			opt.textContent = getLabel(val);
			if (key === selectedKey) opt.selected = true;
			selectEl.appendChild(opt);
		}
	},

	triggerDownload(href, filename) {
		const link = document.createElement("a");
		link.href = href;
		link.download = filename;
		document.body.appendChild(link);
		link.click();
		link.remove();
	},

	downloadBlob(content, mimeType, filename) {
		const blob = new Blob([content], { type: mimeType });
		const url = URL.createObjectURL(blob);
		this.triggerDownload(url, filename);
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	},

	showConfirmDialog(titleText, messageText, items = [], okLabel = "OK, Apply to All", { danger = false } = {}) {
		return new Promise((resolve) => {
			const backdrop = document.createElement("div");
			backdrop.className = "app-confirm-backdrop";

			const dialog = document.createElement("div");
			dialog.className = "app-confirm-dialog";
			dialog.setAttribute("role", "alertdialog");
			dialog.setAttribute("aria-modal", "true");

			const h3 = document.createElement("h3");
			h3.textContent = titleText;

			const p = document.createElement("p");
			p.textContent = messageText;

			const ul = document.createElement("ul");
			ul.className = "app-confirm-list";
			items.forEach((item) => {
				const li = document.createElement("li");
				li.textContent = item;
				ul.appendChild(li);
			});

			const actions = document.createElement("div");
			actions.className = "app-confirm-actions";

			const btnCancel = document.createElement("button");
			btnCancel.type = "button";
			btnCancel.textContent = "Cancel";

			const btnOk = document.createElement("button");
			btnOk.type = "button";
			btnOk.className = danger ? "btn-danger" : "btn-primary";
			btnOk.textContent = okLabel;

			const cleanup = (result) => {
				backdrop.remove();
				resolve(result);
			};

			btnCancel.addEventListener("click", () => cleanup(false));
			btnOk.addEventListener("click", () => cleanup(true));
			backdrop.addEventListener("click", (e) => {
				if (e.target === backdrop) cleanup(false);
			});

			actions.append(btnCancel, btnOk);
			dialog.append(h3, p, ul, actions);
			backdrop.appendChild(dialog);
			document.body.appendChild(backdrop);
		});
	},

	showToast(message, durationMs = 2600) {
		if (!message) return;
		let toast = document.getElementById("mdv-toast");
		if (!toast) {
			toast = document.createElement("div");
			toast.id = "mdv-toast";
			toast.className = "mdv-toast";
			toast.setAttribute("role", "status");
			toast.setAttribute("aria-live", "polite");
			document.body.appendChild(toast);
		}
		toast.textContent = message;
		toast.classList.add("is-visible");
		clearTimeout(toast._hideTimer);
		toast._hideTimer = setTimeout(() => {
			toast.classList.remove("is-visible");
		}, durationMs);
	},

	base64ToUint8Array(base64) {
		const bin = atob(base64);
		const bytes = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		return bytes;
	}
});
