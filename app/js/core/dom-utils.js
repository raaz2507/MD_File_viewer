/**
 * Shared DOM, select-population, download, and modal dialog helpers (DRY).
 */
export const MDVDomUtils = Object.freeze({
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
	}
});
