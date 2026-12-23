/**
 * Animates the mobile notched bottom bar SVG cutout and floating circular orb (SRP).
 */
export class MobileNotchDock {
	constructor(dockEl) {
		this.dockEl = dockEl;
		this.svgEl = dockEl?.querySelector(".mobile-dock-notch-bg") || null;
		this.pathEl = dockEl?.querySelector(".mobile-dock-notch-path") || null;
		this.orbEl = dockEl?.querySelector(".mobile-dock-orb") || null;
		this.currentX = null;
		this.rafId = null;

		if (this.dockEl) {
			window.addEventListener("resize", () => this.sync(true), { passive: true });
		}
	}

	isMobile() {
		return window.matchMedia("(max-width: 640px)").matches;
	}

	buildPath(w, h, notchX, depth) {
		if (notchX === null || depth <= 0.5) {
			return `M 0,0 L ${w},0 L ${w},${h} L 0,${h} Z`;
		}

		// Exact G1 tangent-continuous circular cradle (R=28 around 44px orb -> 6px gap) + fillet (f=10)
		const R = depth * (28 / 32);
		const f = 10;
		const cy = 1;
		const dy = f - cy;
		const dist = R + f;
		const dx = Math.sqrt(Math.max(0, dist * dist - dy * dy));
		const frac = R / dist;
		const tx = dx * frac;
		const ty = cy + dy * frac;

		const cx = Math.max(0, Math.min(w, notchX));
		const leftStart = Math.max(0, cx - dx);
		const rightEnd = Math.min(w, cx + dx);

		return [
			`M 0,0`,
			`L ${leftStart.toFixed(2)},0`,
			`A ${f},${f} 0 0 1 ${(cx - tx).toFixed(2)},${ty.toFixed(2)}`,
			`A ${R.toFixed(2)},${R.toFixed(2)} 0 0 0 ${(cx + tx).toFixed(2)},${ty.toFixed(2)}`,
			`A ${f},${f} 0 0 1 ${rightEnd.toFixed(2)},0`,
			`L ${w},0`,
			`L ${w},${h}`,
			`L 0,${h} Z`
		].join(" ");
	}

	getButtonCenterX(btn) {
		const dockRect = this.dockEl.getBoundingClientRect();
		const btnRect = btn.getBoundingClientRect();
		return btnRect.left - dockRect.left + btnRect.width / 2;
	}

	sync(immediate = false) {
		if (!this.dockEl || !this.svgEl || !this.pathEl || !this.orbEl) return;
		if (!this.isMobile()) {
			if (this.rafId) cancelAnimationFrame(this.rafId);
			this.rafId = null;
			return;
		}

		const rect = this.dockEl.getBoundingClientRect();
		const w = Math.round(rect.width);
		const h = Math.round(rect.height);
		if (w <= 0 || h <= 0) return;

		this.svgEl.setAttribute("viewBox", `0 0 ${w} ${h}`);
		const activeBtn = this.dockEl.querySelector(".side-rail-btn.active");

		if (!activeBtn) {
			this.dockEl.classList.remove("has-active-orb");
			this.pathEl.setAttribute("d", this.buildPath(w, h, null, 0));
			this.currentX = null;
			return;
		}

		const targetX = this.getButtonCenterX(activeBtn);
		this.dockEl.classList.add("has-active-orb");

		if (immediate || this.currentX === null) {
			this.currentX = targetX;
			this.pathEl.setAttribute("d", this.buildPath(w, h, targetX, 32));
			this.orbEl.style.left = `${targetX.toFixed(1)}px`;
			this.orbEl.style.transform = "translate(-50%, 0)";
			return;
		}

		const startX = this.currentX;
		if (Math.abs(targetX - startX) < 1) return;

		if (this.rafId) cancelAnimationFrame(this.rafId);
		const duration = 320;
		const startTime = performance.now();

		const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
		const step = (now) => {
			const raw = Math.min(1, (now - startTime) / duration);
			const eased = easeOutCubic(raw);
			const x = startX + (targetX - startX) * eased;
			const hopY = Math.sin(raw * Math.PI) * -10;
			const scale = 1 + Math.sin(raw * Math.PI) * 0.08;

			this.currentX = x;
			this.pathEl.setAttribute("d", this.buildPath(w, h, x, 32));
			this.orbEl.style.left = `${x.toFixed(1)}px`;
			this.orbEl.style.transform = `translate(-50%, ${hopY.toFixed(1)}px) scale(${scale.toFixed(3)})`;

			if (raw < 1) {
				this.rafId = requestAnimationFrame(step);
			} else {
				this.rafId = null;
				this.orbEl.style.transform = "translate(-50%, 0) scale(1)";
			}
		};
		this.rafId = requestAnimationFrame(step);
	}
}
