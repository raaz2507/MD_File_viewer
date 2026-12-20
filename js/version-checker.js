/**
 * Checks local ./lib/versions.json against jsDelivr latest versions in the background (SRP).
 * Never blocks rendering; caches results for 24 hours.
 */
class LibraryVersionChecker {
	constructor() {
		this.cacheKey = "mdv_lib_update_check";
		this.cacheTtlMs = 24 * 60 * 60 * 1000;
		this.dismissKey = "mdv_lib_update_dismissed";
	}

	async check() {
		if (window.location.protocol === "file:" || !navigator.onLine) return;

		try {
			const localRes = await fetch("lib/versions.json", { cache: "no-store" });
			if (!localRes.ok) return;
			const localData = await localRes.json();
			const localPkgs = localData?.packages || {};
			const pkgNames = Object.keys(localPkgs);
			if (pkgNames.length === 0) return;

			const latestPkgs = await this.getLatestVersions(pkgNames);
			const updates = pkgNames
				.filter((name) => latestPkgs[name] && latestPkgs[name] !== localPkgs[name])
				.map((name) => ({ name, current: localPkgs[name], latest: latestPkgs[name] }));

			if (updates.length === 0) return;

			const signature = updates.map((u) => `${u.name}@${u.latest}`).join(",");
			if (sessionStorage.getItem(this.dismissKey) === signature) return;

			this.showUpdateToast(updates, signature);
		} catch {
			// Ignore offline or CORS errors silently.
		}
	}

	async getLatestVersions(pkgNames) {
		try {
			const cachedRaw = localStorage.getItem(this.cacheKey);
			if (cachedRaw) {
				const cached = JSON.parse(cachedRaw);
				if (cached?.ts && Date.now() - cached.ts < this.cacheTtlMs && cached.versions) {
					return cached.versions;
				}
			}
		} catch {
			// Ignore cache parse errors.
		}

		const entries = await Promise.all(
			pkgNames.map(async (pkg) => {
				try {
					const res = await fetch(`https://data.jsdelivr.com/v1/packages/npm/${pkg}/resolved`);
					if (!res.ok) return [pkg, null];
					const data = await res.json();
					return [pkg, data.version || null];
				} catch {
					return [pkg, null];
				}
			})
		);

		const versions = Object.fromEntries(entries.filter(([, ver]) => Boolean(ver)));
		try {
			localStorage.setItem(this.cacheKey, JSON.stringify({ ts: Date.now(), versions }));
		} catch {
			// Ignore storage errors.
		}
		return versions;
	}

	showUpdateToast(updates, signature) {
		if (document.querySelector(".lib-update-toast")) return;

		const toast = document.createElement("div");
		toast.className = "lib-update-toast";
		toast.setAttribute("role", "status");

		const summary = updates.map((u) => `${u.name} (${u.current} → ${u.latest})`).join(", ");
		toast.innerHTML = `
			<div class="lib-update-body">
				<strong>🔔 Library Update Available</strong>
				<p>${summary}</p>
				<small>Run <code>update-libs.ps1</code> to update local <code>lib/</code>.</small>
			</div>
			<button type="button" class="lib-update-close" title="Dismiss" aria-label="Dismiss update notice">✕</button>
		`;

		toast.querySelector(".lib-update-close")?.addEventListener("click", () => {
			try {
				sessionStorage.setItem(this.dismissKey, signature);
			} catch {
				// Ignore storage errors.
			}
			toast.remove();
		});

		document.body.appendChild(toast);
	}
}

window.LibraryVersionChecker = LibraryVersionChecker;
document.addEventListener("DOMContentLoaded", () => {
	setTimeout(() => {
		const checker = new window.LibraryVersionChecker();
		void checker.check();
	}, 1800);
});
