/**
 * Manages floating side panels, backdrop state, and panel keyboard shortcuts (SRP).
 */
export class PanelManager {
	constructor(elements, mobileDock) {
		this.elements = elements;
		this.mobileDock = mobileDock;
		this.panelMap = {
			files: { panel: elements.sidebar, btn: elements.btnExpandSidebar, backdrop: true },
			outline: { panel: elements.outlinePanel, btn: elements.btnToggleOutline, backdrop: true },
			controls: { panel: elements.controlsPanel, btn: elements.btnToggleControls, backdrop: false },
			status: { panel: elements.statusPanel, btn: elements.btnToggleStatus, backdrop: true },
			print: { panel: elements.printPanel, btn: elements.btnTogglePrint, backdrop: true },
			danger: { panel: elements.dangerPanel, btn: elements.btnToggleDanger, backdrop: true },
			editor: { panel: elements.editorPanel, btn: elements.btnToggleEditor, backdrop: false }
		};
	}

	open(panelName) {
		let showBackdrop = false;
		Object.entries(this.panelMap).forEach(([key, entry]) => {
			const isOpen = key === panelName;
			entry.panel?.classList.toggle("open", isOpen);
			entry.panel?.setAttribute("aria-hidden", String(!isOpen));
			entry.btn?.classList.toggle("active", isOpen);
			if (isOpen && entry.backdrop) showBackdrop = true;
		});
		this.elements.panelBackdrop?.classList.toggle("open", showBackdrop);
		this.mobileDock?.sync();
	}

	toggle(panelName) {
		const target = this.panelMap[panelName]?.panel;
		const isOpen = target?.classList.contains("open");
		this.open(isOpen ? null : panelName);
	}

	bindEvents({ onSave, onFind, onBeforeStatus, onBeforePrint, onBeforeDanger }) {
		const closeBtns = [
			this.elements.btnCollapseSidebar,
			this.elements.btnCollapseOutline,
			this.elements.btnCollapseControls,
			this.elements.btnCollapseStatus,
			this.elements.btnPrintClose,
			this.elements.btnDangerClose,
			this.elements.btnCollapseEditor,
			this.elements.panelBackdrop
		];
		closeBtns.forEach((btn) => btn?.addEventListener("click", () => this.open(null)));

		this.elements.btnExpandSidebar?.addEventListener("click", () => this.toggle("files"));
		this.elements.btnToggleOutline?.addEventListener("click", () => this.toggle("outline"));
		this.elements.btnToggleControls?.addEventListener("click", () => this.toggle("controls"));
		this.elements.btnToggleEditor?.addEventListener("click", () => this.toggle("editor"));

		this.elements.btnToggleStatus?.addEventListener("click", async () => {
			await onBeforeStatus?.();
			this.toggle("status");
		});
		this.elements.btnTogglePrint?.addEventListener("click", async () => {
			const isOpen = this.elements.printPanel?.classList.contains("open");
			if (!isOpen) await onBeforePrint?.();
			this.toggle("print");
		});
		this.elements.btnToggleDanger?.addEventListener("click", () => {
			const isOpen = this.elements.dangerPanel?.classList.contains("open");
			if (!isOpen) onBeforeDanger?.();
			this.toggle("danger");
		});

		document.addEventListener("keydown", (e) => {
			const mod = e.ctrlKey || e.metaKey;
			const key = e.key.toLowerCase();
			if (mod && key === "s") {
				e.preventDefault();
				onSave?.();
			} else if (mod && key === "f") {
				e.preventDefault();
				onFind?.();
			} else if (mod && key === "e") {
				e.preventDefault();
				this.toggle("editor");
			} else if (mod && key === "b") {
				e.preventDefault();
				this.toggle("files");
			} else if (e.key === "Escape") {
				this.open(null);
			}
		});
		this.initControlsTabs();
	}

	initControlsTabs() {
		const tabBar = document.getElementById("controls-folder-tabs");
		const actions = document.getElementById("controls-toolbar-actions");
		if (!tabBar || !actions) return;

		const tabs = Array.from(tabBar.querySelectorAll(".controls-folder-tab"));
		const valid = new Set(["text", "code", "diagrams"]);
		const setActiveTab = (tabName, persist = true) => {
			if (!valid.has(tabName)) return;
			actions.dataset.activeTab = tabName;
			tabs.forEach((btn) => {
				const active = btn.dataset.ctrlTab === tabName;
				btn.classList.toggle("is-active", active);
				btn.setAttribute("aria-selected", String(active));
			});
			if (persist) {
				try {
					localStorage.setItem("mdviewer_controls_tab", tabName);
				} catch {}
			}
		};

		try {
			const saved = localStorage.getItem("mdviewer_controls_tab");
			if (saved && valid.has(saved)) setActiveTab(saved, false);
		} catch {}

		tabs.forEach((btn) => {
			btn.addEventListener("click", () => {
				setActiveTab(btn.dataset.ctrlTab);
			});
		});
	}
}
