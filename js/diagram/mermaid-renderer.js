/**
 * Configures Mermaid themes/styles, builds diagram DOM wrappers, and handles lazy/batch rendering (SRP).
 */
class MermaidRenderer {
	constructor(config, onWrapperReady) {
		this.config = config;
		this.onWrapperReady = onWrapperReady;
		this.observer = null;
		this.diagramStyle = "auto";
		this.mermaidTheme = "dark";
	}

	resolveMermaidTheme(appMermaidTheme, style = this.diagramStyle) {
		const isDark = appMermaidTheme === "dark";
		switch (style) {
			case "neo": return isDark ? "neo-dark" : "neo";
			case "redux": return isDark ? "redux-dark" : "redux";
			case "redux-color": return isDark ? "redux-dark-color" : "redux-color";
			case "classic": return isDark ? "classic-dark" : "classic";
			case "forest": return "forest";
			case "neutral": return "neutral";
			case "sketch": return appMermaidTheme;
			case "auto":
			default: return appMermaidTheme;
		}
	}

	configureMermaid(appMermaidTheme, style = this.diagramStyle) {
		this.mermaidTheme = appMermaidTheme;
		this.diagramStyle = style || "auto";
		if (typeof mermaid === "undefined") return;
		mermaid.initialize({
			startOnLoad: false,
			theme: this.resolveMermaidTheme(appMermaidTheme, this.diagramStyle),
			securityLevel: "loose",
			flowchart: { useMaxWidth: false, htmlLabels: true },
			sequence: { useMaxWidth: false },
			class: { useMaxWidth: false },
			er: { useMaxWidth: false },
			state: { useMaxWidth: false },
			gantt: {
				useMaxWidth: false,
				barHeight: 28,
				barGap: 8,
				topPadding: 55,
				leftPadding: 175,
				rightPadding: 40,
				fontSize: 11,
				sectionFontSize: 13
			}
		});
	}

	formatDiagramSource(diagramCode) {
		return diagramCode;
	}

	createDiagramWrapper(diagramCode, idx) {
		const wrapper = document.createElement("div");
		wrapper.className = "diagram-wrapper";
		wrapper.innerHTML = `
			<button class="btn-fullscreen-close" type="button" title="Close Fullscreen (Esc)" aria-label="Close Fullscreen">✕</button>
			<div class="diagram-corner-actions">
				<button class="btn-diagram-controls" type="button" title="Diagram Controls" aria-label="Diagram Controls">⚙️</button>
				<button class="btn-diagram-fs-quick" type="button" title="Fullscreen" aria-label="Fullscreen">⛶</button>
			</div>
			<div class="diagram-toolbar">
				<span class="controls-title">📊 Interactive Diagram Controls</span>
				<div class="btn-group">
					<button class="btn-zoom-out" title="Zoom Out" aria-label="Zoom Out">➖</button>
					<input type="range" class="scale-slider" min="${this.config.minScale * 100}" max="${this.config.maxScale * 100}" value="100" title="Diagram Scale">
					<span class="scale-label">100%</span>
					<button class="btn-zoom-in" title="Zoom In" aria-label="Zoom In">➕</button>
					<button class="btn-fit" title="Fit to Screen" aria-label="Fit to Screen"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/><rect x="7" y="7" width="10" height="10" rx="1"/></svg></button>
					<button class="btn-reset" title="Actual Size (100%)">1:1</button>
					<button class="btn-export-svg" title="Download Diagram as SVG">⬇ SVG</button>
					<button class="btn-export-png" title="Download Diagram as PNG">⬇ PNG</button>
					<button class="btn-open-drawio" type="button" title="Open &amp; Edit in Draw.io">✏️ Draw.io</button>
					<button class="btn-move-nodes" type="button" title="Drag &amp; Move Diagram Nodes" aria-pressed="false">✋ Move</button>
					<div class="view-mode-slider diagram-layout-slider" role="radiogroup" aria-label="Diagram Layout">
						<span class="view-mode-thumb" aria-hidden="true"></span>
						<button type="button" class="view-mode-btn" data-layout-mode="default" role="radio" aria-checked="false" title="Default Mermaid Layout">Default</button>
						<button type="button" class="view-mode-btn" data-layout-mode="custom" role="radio" aria-checked="true" title="Custom / Loaded Layout">Custom</button>
					</div>
					<button class="btn-reset-layout" type="button" title="Reset Moved Nodes" hidden>↺ Reset</button>
					<button class="btn-toggle-code" type="button" title="View / Hide Mermaid Code" aria-label="View / Hide Mermaid Code">&lt;/&gt;</button>
					<button class="btn-fullscreen" title="Toggle Fullscreen (Esc to exit)">⛶ Fullscreen</button>
				</div>
				<button class="btn-controls-close" type="button" title="Close Controls (Esc)" aria-label="Close Controls">✕</button>
			</div>
			<div class="diagram-code-panel" hidden>
				<div class="diagram-code-header">
					<span>Mermaid Source Code</span>
					<button class="btn-copy-diagram-code" type="button" title="Copy Mermaid Code">📋 Copy</button>
				</div>
				<pre><code class="language-mermaid"></code></pre>
			</div>
			<div class="diagram-viewport">
				<div class="mermaid" id="mermaid-diagram-${Date.now()}-${idx}"></div>
			</div>
		`;
		wrapper._diagramCode = diagramCode;
		wrapper._diagramIndex = idx;
		const mermaidEl = wrapper.querySelector(".mermaid");
		if (mermaidEl) {
			mermaidEl.textContent = this.formatDiagramSource(diagramCode);
			if (/^\s*(?:%%\{[\s\S]*?\}%%\s*)*gantt\b/i.test(diagramCode)) {
				mermaidEl.style.width = "1650px";
			}
		}
		const codeEl = wrapper.querySelector(".diagram-code-panel code");
		if (codeEl) {
			codeEl.textContent = diagramCode.trim();
			if (typeof hljs !== "undefined" && hljs.getLanguage("mermaid")) {
				hljs.highlightElement(codeEl);
			}
		}
		return wrapper;
	}

	async renderInContainer(container, { lazy = true } = {}) {
		this.observer?.disconnect();
		this.observer = null;

		const codeBlocks = container.querySelectorAll("pre code.language-mermaid");
		const wrappers = [];
		codeBlocks.forEach((codeEl, idx) => {
			const wrapper = this.createDiagramWrapper(codeEl.textContent, idx);
			wrapper.dataset.rendered = "false";
			codeEl.parentElement.replaceWith(wrapper);
			wrappers.push(wrapper);
		});

		if (wrappers.length === 0 || typeof mermaid === "undefined") return;

		if (!lazy || typeof IntersectionObserver === "undefined") {
			await this.renderWrappersBatch(wrappers);
			return;
		}

		const scrollRoot = container.closest?.(".doc-scroll-area") || null;
		this.observer = new IntersectionObserver(
			(entries) => {
				entries.forEach((entry) => {
					if (!entry.isIntersecting) return;
					const wrapper = entry.target;
					this.observer?.unobserve(wrapper);
					void this.renderSingleWrapper(wrapper);
				});
			},
			{ root: scrollRoot, rootMargin: "450px 0px" }
		);

		wrappers.forEach((wrapper) => this.observer.observe(wrapper));
	}

	async renderSingleWrapper(wrapper) {
		if (wrapper.dataset.rendered === "true" || wrapper.dataset.rendering === "true") return;
		const mermaidEl = wrapper.querySelector(".mermaid");
		if (!mermaidEl || typeof mermaid === "undefined") return;

		wrapper.dataset.rendering = "true";
		try {
			await mermaid.run({ nodes: [mermaidEl] });
		} catch (err) {
			console.warn("Mermaid rendering notice:", err);
		} finally {
			delete wrapper.dataset.rendering;
			wrapper.dataset.rendered = "true";
		}
		this.onWrapperReady?.(wrapper);
	}

	async renderWrappersBatch(wrappers) {
		const nodes = [];
		wrappers.forEach((wrapper) => {
			if (wrapper.dataset.rendered === "true" || wrapper.dataset.rendering === "true") return;
			const mermaidEl = wrapper.querySelector(".mermaid");
			if (mermaidEl) nodes.push(mermaidEl);
		});
		if (nodes.length === 0 || typeof mermaid === "undefined") return;

		try {
			await mermaid.run({ nodes });
		} catch (err) {
			console.warn("Mermaid rendering notice:", err);
		}
		wrappers.forEach((wrapper) => {
			if (wrapper.dataset.rendered === "true") return;
			wrapper.dataset.rendered = "true";
			this.onWrapperReady?.(wrapper);
		});
	}

	async renderAllPending(container) {
		this.observer?.disconnect();
		const pending = Array.from(container.querySelectorAll('.diagram-wrapper[data-rendered="false"]'));
		if (pending.length > 0) {
			await this.renderWrappersBatch(pending);
		}
	}

	async rerenderForTheme(container, mermaidTheme) {
		this.configureMermaid(mermaidTheme);
		if (!container || typeof mermaid === "undefined") return;

		const pendingWrappers = Array.from(container.querySelectorAll('.diagram-wrapper[data-rendered="false"]'));
		pendingWrappers.forEach((wrapper) => {
			const mermaidEl = wrapper.querySelector(".mermaid");
			if (mermaidEl && wrapper._diagramCode) {
				mermaidEl.textContent = this.formatDiagramSource(wrapper._diagramCode);
			}
		});

		const renderedWrappers = Array.from(container.querySelectorAll('.diagram-wrapper[data-rendered="true"]'));
		if (renderedWrappers.length === 0) return;

		const nodes = [];
		renderedWrappers.forEach((wrapper) => {
			const mermaidEl = wrapper.querySelector(".mermaid");
			if (!mermaidEl || !wrapper._diagramCode) return;
			mermaidEl.removeAttribute("data-processed");
			mermaidEl.style.width = "";
			mermaidEl.style.height = "";
			mermaidEl.textContent = this.formatDiagramSource(wrapper._diagramCode);
			if (/^\s*(?:%%\{[\s\S]*?\}%%\s*)*gantt\b/i.test(wrapper._diagramCode)) {
				mermaidEl.style.width = "1650px";
			}
			nodes.push(mermaidEl);
		});

		if (nodes.length === 0) return;
		try {
			await mermaid.run({ nodes });
		} catch (err) {
			console.warn("Mermaid theme re-render notice:", err);
		}
		renderedWrappers.forEach((wrapper) => this.onWrapperReady?.(wrapper));
	}
}
window.MermaidRenderer = MermaidRenderer;
