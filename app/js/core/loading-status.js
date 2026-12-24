/**
 * Renders and updates a centered, animated loading/progress/error card inside a container (SRP).
 */
export const LoadingStatusCard = Object.freeze({
	show(container, { title = "Loading document...", detail = "Preparing viewer...", percent = 15 } = {}) {
		if (!container) return;
		let card = container.querySelector(".mdv-status-center");
		if (!card) {
			container.innerHTML = "";
			card = document.createElement("div");
			card.className = "mdv-status-center";
			card.setAttribute("role", "status");
			card.setAttribute("aria-live", "polite");
			card.innerHTML = `
				<div class="mdv-status-card">
					<div class="mdv-status-spinner" aria-hidden="true"></div>
					<h3 class="mdv-status-title"></h3>
					<p class="mdv-status-detail"></p>
					<div class="mdv-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100">
						<div class="mdv-progress-fill"></div>
					</div>
					<span class="mdv-status-pct"></span>
				</div>
			`;
			container.appendChild(card);
		}
		this.update(container, { title, detail, percent });
	},

	update(container, { title, detail, percent } = {}) {
		const card = container?.querySelector(".mdv-status-center");
		if (!card) return;
		card.classList.remove("is-error");
		if (title !== undefined) {
			const el = card.querySelector(".mdv-status-title");
			if (el) el.textContent = title;
		}
		if (detail !== undefined) {
			const el = card.querySelector(".mdv-status-detail");
			if (el) el.textContent = detail;
		}
		if (typeof percent === "number" && Number.isFinite(percent)) {
			const clamped = Math.max(0, Math.min(100, Math.round(percent)));
			const fill = card.querySelector(".mdv-progress-fill");
			const track = card.querySelector(".mdv-progress-track");
			const pctEl = card.querySelector(".mdv-status-pct");
			if (fill) fill.style.width = `${clamped}%`;
			if (track) track.setAttribute("aria-valuenow", String(clamped));
			if (pctEl) pctEl.textContent = `${clamped}%`;
		}
	},

	showError(container, { title = "Could Not Open Document", detail = "An unexpected error occurred." } = {}) {
		if (!container) return;
		this.show(container, { title, detail, percent: 100 });
		const card = container.querySelector(".mdv-status-center");
		if (!card) return;
		card.classList.add("is-error");
		const pctEl = card.querySelector(".mdv-status-pct");
		if (pctEl) pctEl.textContent = "Failed";
	}
});
