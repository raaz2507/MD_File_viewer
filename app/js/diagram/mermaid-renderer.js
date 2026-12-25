let mermaidModulePromise = null;
let cachedMermaid = null;

async function loadMermaid() {
	if (cachedMermaid) return cachedMermaid;
	if (!mermaidModulePromise) {
		mermaidModulePromise = import("mermaid").then((mod) => {
			cachedMermaid = mod.default || mod;
			return cachedMermaid;
		});
	}
	return mermaidModulePromise;
}

/**
 * Configures Mermaid themes/styles, builds diagram DOM wrappers, and handles lazy/batch rendering (SRP).
 */
export class MermaidRenderer {
	constructor(config, onWrapperReady, layoutStore = null) {
		this.config = config;
		this.onWrapperReady = onWrapperReady;
		this.layoutStore = layoutStore;
		this.observer = null;
		this.diagramStyle = "auto";
		this.mermaidTheme = "dark";
		this.mermaidSettings = {
			curve: "basis",
			direction: "auto",
			spacing: "normal",
			fontSize: 14,
			syncDocFont: true,
			showSequenceNumbers: false,
			mirrorActors: true,
			htmlLabels: true
		};
	}

	getEffectiveConfig(wrapper) {
		const idx = wrapper?._diagramIndex;
		const override = this.layoutStore?.getDiagramOverride(idx) || null;
		const style = override?.style || this.diagramStyle;
		const settings = override ? { ...this.mermaidSettings, ...override } : this.mermaidSettings;
		return { style, settings, hasOverride: Boolean(override), override };
	}

	getConfigSignature(style, settings) {
		const s = settings || this.mermaidSettings;
		return [
			style || "auto",
			s.curve || "basis",
			s.spacing || "normal",
			Number(s.fontSize) || 14,
			s.syncDocFont !== false,
			Boolean(s.showSequenceNumbers),
			s.mirrorActors !== false,
			s.htmlLabels !== false
		].join("|");
	}

	setMermaidSettings(nextSettings) {
		this.mermaidSettings = { ...this.mermaidSettings, ...(nextSettings || {}) };
	}

	resolveMermaidTheme(appMermaidTheme, style = this.diagramStyle) {
		const isDark = appMermaidTheme === "dark";
		switch (style) {
			case "pastel": return isDark ? "redux-dark-color" : "redux-color";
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

	resolveDocFontFamily() {
		const fam = document.documentElement.dataset.fontFamily || "sans-serif";
		if (fam === "serif") return "Georgia, 'Times New Roman', serif";
		if (fam === "monospace") return "'Cascadia Code', Consolas, monospace";
		return "'Inter', system-ui, -apple-system, sans-serif";
	}

	configureMermaid(appMermaidTheme, style = this.diagramStyle, settings = this.mermaidSettings, { persist = true } = {}) {
		const activeStyle = style || "auto";
		const s = settings || this.mermaidSettings;
		if (persist) {
			this.mermaidTheme = appMermaidTheme;
			this.diagramStyle = activeStyle;
		}
		if (!cachedMermaid) return;

		const spacingPresets = {
			compact: { nodeSpacing: 28, rankSpacing: 32, diagramPadding: 10, entityPadding: 10 },
			normal: { nodeSpacing: 50, rankSpacing: 50, diagramPadding: 16, entityPadding: 15 },
			spacious: { nodeSpacing: 80, rankSpacing: 80, diagramPadding: 24, entityPadding: 22 }
		};
		const sp = spacingPresets[s.spacing] || spacingPresets.normal;
		const fontSize = Number(s.fontSize) || 14;
		const themeVars = { fontSize: `${fontSize}px` };
		if (s.syncDocFont !== false) {
			themeVars.fontFamily = this.resolveDocFontFamily();
		}

		const initCfg = {
			startOnLoad: false,
			theme: this.resolveMermaidTheme(appMermaidTheme, activeStyle),
			securityLevel: "strict",
			themeVariables: themeVars,
			flowchart: {
				useMaxWidth: false,
				htmlLabels: s.htmlLabels !== false,
				curve: s.curve || "basis",
				nodeSpacing: sp.nodeSpacing,
				rankSpacing: sp.rankSpacing,
				diagramPadding: sp.diagramPadding
			},
			sequence: {
				useMaxWidth: false,
				showSequenceNumbers: Boolean(s.showSequenceNumbers),
				mirrorActors: s.mirrorActors !== false
			},
			class: { useMaxWidth: false, nodeSpacing: sp.nodeSpacing, rankSpacing: sp.rankSpacing },
			er: { useMaxWidth: false, entityPadding: sp.entityPadding },
			state: { useMaxWidth: false, nodeSpacing: sp.nodeSpacing, rankSpacing: sp.rankSpacing },
			gantt: {
				useMaxWidth: false,
				barHeight: 28,
				barGap: 8,
				topPadding: 55,
				leftPadding: 175,
				rightPadding: 40,
				fontSize: Math.max(10, fontSize - 3),
				sectionFontSize: Math.max(11, fontSize - 1)
			}
		};

		if (activeStyle === "sketch") {
			initCfg.look = "handDrawn";
		} else if (s.look && s.look !== "default") {
			initCfg.look = s.look;
		}
		cachedMermaid.initialize(initCfg);
	}

	formatDiagramSource(diagramCode, direction = this.mermaidSettings?.direction) {
		const dir = direction;
		if (!dir || dir === "auto" || typeof diagramCode !== "string") return diagramCode;

		// Flowchart / Graph: replace header direction (TD|TB|LR|BT|RL)
		if (/^(?:\s*%%[^\n]*\n|\s*)*(?:flowchart|graph)\s+(?:TD|TB|LR|BT|RL)\b/i.test(diagramCode)) {
			return diagramCode.replace(
				/^((?:\s*%%[^\n]*\n|\s*)*)((?:flowchart|graph)\s+)(?:TD|TB|LR|BT|RL)\b/i,
				`$1$2${dir}`
			);
		}

		// ER, Class, State diagrams: support `direction TB|BT|LR|RL` inside the diagram body
		if (/^(?:\s*%%[^\n]*\n|\s*)*(?:erDiagram|classDiagram|stateDiagram(?:-v2)?)\b/i.test(diagramCode)) {
			const bodyDir = dir === "TD" ? "TB" : dir;
			if (/^((?:\s*%%[^\n]*\n|\s*)*(?:erDiagram|classDiagram|stateDiagram(?:-v2)?)\b[^\n]*\n(?:\s*%%[^\n]*\n)*)\s*direction\s+(?:TD|TB|LR|BT|RL)\b/i.test(diagramCode)) {
				return diagramCode.replace(
					/^((?:\s*%%[^\n]*\n|\s*)*(?:erDiagram|classDiagram|stateDiagram(?:-v2)?)\b[^\n]*\n(?:\s*%%[^\n]*\n)*)\s*direction\s+(?:TD|TB|LR|BT|RL)\b/i,
					`$1    direction ${bodyDir}`
				);
			}
			return diagramCode.replace(
				/^((?:\s*%%[^\n]*\n|\s*)*(?:erDiagram|classDiagram|stateDiagram(?:-v2)?)\b[^\n]*\n)/i,
				`$1    direction ${bodyDir}\n`
			);
		}

		return diagramCode;
	}

	applyPastelPalette(svg) {
		if (!svg) return;
		const isDark = this.mermaidTheme === "dark";
		const palette = isDark
			? [
				{ fill: "#1e3a5f", stroke: "#38bdf8", text: "#e0f2fe" },
				{ fill: "#2e1065", stroke: "#a78bfa", text: "#ede9fe" },
				{ fill: "#064e3b", stroke: "#34d399", text: "#d1fae5" },
				{ fill: "#365314", stroke: "#a3e635", text: "#ecfccb" },
				{ fill: "#1f2937", stroke: "#6b7280", text: "#f3f4f6" }
			]
			: [
				{ fill: "#e0f2fe", stroke: "#7dd3fc", text: "#0f172a" },
				{ fill: "#ede9fe", stroke: "#c4b5fd", text: "#1e1b4b" },
				{ fill: "#d1fae5", stroke: "#6ee7b7", text: "#064e3b" },
				{ fill: "#ecfccb", stroke: "#bef264", text: "#1a2e05" },
				{ fill: "#f3f4f6", stroke: "#d1d5db", text: "#111827" }
			];

		svg.querySelectorAll("g.node").forEach((node, idx) => {
			const c = palette[idx % palette.length];
			const isErEntity = node.id?.startsWith("entity-") || node.querySelectorAll("rect, path.basic").length > 2;
			node.querySelectorAll("rect, polygon, circle, ellipse, path, line").forEach((shape) => {
				const tag = shape.tagName.toLowerCase();
				if (tag === "rect" && !isErEntity) {
					shape.setAttribute("rx", "10");
					shape.setAttribute("ry", "10");
				}
				const curFill = shape.style.fill || shape.getAttribute("fill") || "";
				if (curFill !== "none") {
					shape.style.fill = c.fill;
				}
				shape.style.stroke = c.stroke;
				shape.style.strokeWidth = "1.5px";
			});
			node.querySelectorAll(".nodeLabel, span, p, text, tspan").forEach((lbl) => {
				lbl.style.color = c.text;
				lbl.style.fill = c.text;
			});
		});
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
				<div class="diagram-toolbar-top">
					<span class="controls-title">📊 Interactive Diagram Controls</span>
					<button class="btn-controls-close" type="button" title="Close Controls (Esc)" aria-label="Close Controls">✕</button>
				</div>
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
				<div class="diagram-local-settings">
					<div class="diagram-local-header">
						<span class="diagram-local-badge" title="Follows global Diagrams panel or uses custom settings">Global</span>
						<button class="btn-diagram-use-global" type="button" title="Reset this diagram to Global settings" disabled>↺ Use Global</button>
					</div>
					<div class="diagram-ctrl-grid">
						<label class="diagram-ctrl-row">
							<span>Style</span>
							<select class="local-mermaid-style" aria-label="Diagram Style">
								<option value="auto">Auto</option>
								<option value="pastel">🎨 Pastel</option>
								<option value="neo">Neo</option>
								<option value="redux">Redux</option>
								<option value="redux-color">Color</option>
								<option value="classic">Classic</option>
								<option value="forest">Forest</option>
								<option value="neutral">Neutral</option>
								<option value="sketch">✏️ Sketch</option>
							</select>
						</label>
						<label class="diagram-ctrl-row">
							<span>Curve</span>
							<select class="local-mermaid-curve" aria-label="Diagram Curve">
								<option value="basis">Basis</option>
								<option value="linear">Linear</option>
								<option value="stepBefore">Step Before</option>
								<option value="stepAfter">Step After</option>
								<option value="monotoneX">Monotone</option>
							</select>
						</label>
						<label class="diagram-ctrl-row">
							<span>Dir</span>
							<select class="local-mermaid-dir" aria-label="Diagram Direction">
								<option value="auto">Auto</option>
								<option value="TD">TD ⬇</option>
								<option value="LR">LR ➡</option>
								<option value="BT">BT ⬆</option>
								<option value="RL">RL ⬅</option>
							</select>
						</label>
						<label class="diagram-ctrl-row">
							<span>Spacing</span>
							<select class="local-mermaid-spacing" aria-label="Diagram Spacing">
								<option value="compact">Compact</option>
								<option value="normal">Normal</option>
								<option value="spacious">Spacious</option>
							</select>
						</label>
						<div class="diagram-ctrl-row">
							<span>Font</span>
							<div class="diagram-font-combobox local-mermaid-font-combobox">
								<input type="text" class="diagram-font-input" inputmode="numeric" value="14px" aria-label="Diagram Font Size" placeholder="14px">
								<button type="button" class="diagram-font-chevron" aria-label="Choose Font Size" aria-expanded="false">▾</button>
								<ul class="diagram-font-menu" role="listbox" hidden>
									<li role="option" data-value="10">10px</li>
									<li role="option" data-value="12">12px</li>
									<li role="option" data-value="14">14px</li>
									<li role="option" data-value="16">16px</li>
									<li role="option" data-value="18">18px</li>
									<li role="option" data-value="20">20px</li>
									<li role="option" data-value="24">24px</li>
									<li role="option" data-value="28">28px</li>
								</ul>
							</div>
						</div>
					</div>
					<div class="diagram-local-toggles">
						<button class="mdv-switch-btn local-toggle-btn" data-setting="showSequenceNumbers" type="button" title="Toggle Sequence Step Numbers" aria-pressed="false"><span>#️⃣ Seq Nums</span><span class="mdv-switch" aria-hidden="true"></span></button>
						<button class="mdv-switch-btn local-toggle-btn" data-setting="mirrorActors" type="button" title="Toggle Sequence Bottom Actors" aria-pressed="true"><span>👥 Bottom Actors</span><span class="mdv-switch" aria-hidden="true"></span></button>
						<button class="mdv-switch-btn local-toggle-btn" data-setting="syncDocFont" type="button" title="Sync Diagram Font with Document" aria-pressed="true"><span>🔤 Sync Font</span><span class="mdv-switch" aria-hidden="true"></span></button>
						<button class="mdv-switch-btn local-toggle-btn" data-setting="htmlLabels" type="button" title="Use Rich HTML Labels" aria-pressed="true"><span>🏷️ HTML Labels</span><span class="mdv-switch" aria-hidden="true"></span></button>
					</div>
				</div>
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
		const eff = this.getEffectiveConfig(wrapper);
		wrapper.classList.toggle("has-custom-settings", eff.hasOverride);
		const mermaidEl = wrapper.querySelector(".mermaid");
		if (mermaidEl) {
			mermaidEl.textContent = this.formatDiagramSource(diagramCode, eff.settings.direction);
			if (/^\s*(?:%%\{[\s\S]*?\}%%\s*)*gantt\b/i.test(diagramCode)) {
				mermaidEl.style.width = "1650px";
			}
		}
		const codeEl = wrapper.querySelector(".diagram-code-panel code");
		if (codeEl) {
			codeEl.textContent = diagramCode.trim();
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
		document.dispatchEvent(new CustomEvent("mdviewer:diagram-overrides-changed"));

		if (wrappers.length === 0) return;

		await loadMermaid();
		this.configureMermaid(this.mermaidTheme, this.diagramStyle, this.mermaidSettings, { persist: false });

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
		if (!mermaidEl) return;

		const mermaid = await loadMermaid();

		if (mermaidEl.querySelector("svg") && !mermaidEl.querySelector('svg[aria-roledescription="error"], .error-icon')) {
			wrapper.dataset.rendered = "true";
			this.onWrapperReady?.(wrapper);
			return;
		}

		const eff = this.getEffectiveConfig(wrapper);
		const source = this.formatDiagramSource(wrapper._diagramCode || mermaidEl.textContent || "", eff.settings.direction);
		mermaidEl.removeAttribute("data-processed");
		mermaidEl.textContent = source;

		wrapper.dataset.rendering = "true";
		try {
			if (eff.hasOverride) {
				this.configureMermaid(this.mermaidTheme, eff.style, eff.settings, { persist: false });
			}
			if (typeof mermaid.parse === "function") {
				await mermaid.parse(source);
			}
			await mermaid.run({ nodes: [mermaidEl] });
			if (mermaidEl.querySelector('svg[aria-roledescription="error"], .error-icon')) {
				this.renderSyntaxErrorCard(wrapper, "Invalid Mermaid syntax.");
			}
		} catch (err) {
			this.renderSyntaxErrorCard(wrapper, err?.message || String(err));
		} finally {
			if (eff.hasOverride) {
				this.configureMermaid(this.mermaidTheme, this.diagramStyle, this.mermaidSettings, { persist: false });
			}
			wrapper.style.minHeight = "";
			delete wrapper.dataset.rendering;
			wrapper.dataset.rendered = "true";
		}
		this.onWrapperReady?.(wrapper);
	}

	renderSyntaxErrorCard(wrapper, message) {
		const viewport = wrapper.querySelector(".diagram-viewport");
		if (!viewport) return;
		viewport.innerHTML = "";
		const card = document.createElement("div");
		card.className = "diagram-error-card";

		const title = document.createElement("div");
		title.className = "diagram-error-title";
		title.textContent = "⚠️ Mermaid Syntax Error";

		const msg = document.createElement("pre");
		msg.className = "diagram-error-msg";
		msg.textContent = (message || "Invalid Mermaid syntax").trim();

		card.append(title, msg);
		viewport.appendChild(card);
		wrapper.classList.add("has-diagram-error");
	}

	async renderWrappersBatch(wrappers) {
		const groups = new Map();
		wrappers.forEach((wrapper) => {
			if (wrapper.dataset.rendered === "true" || wrapper.dataset.rendering === "true") return;
			const mermaidEl = wrapper.querySelector(".mermaid");
			if (!mermaidEl) return;
			const eff = this.getEffectiveConfig(wrapper);
			const sig = this.getConfigSignature(eff.style, eff.settings);
			if (!groups.has(sig)) {
				groups.set(sig, { eff, wrappers: [], nodes: [] });
			}
			const g = groups.get(sig);
			g.wrappers.push(wrapper);
			g.nodes.push(mermaidEl);
		});
		if (groups.size === 0) return;

		const mermaid = await loadMermaid();

		const globalSig = this.getConfigSignature(this.diagramStyle, this.mermaidSettings);
		let needRestore = false;

		for (const [sig, group] of groups.entries()) {
			if (sig !== globalSig) {
				this.configureMermaid(this.mermaidTheme, group.eff.style, group.eff.settings, { persist: false });
				needRestore = true;
			} else if (needRestore) {
				this.configureMermaid(this.mermaidTheme, this.diagramStyle, this.mermaidSettings, { persist: false });
				needRestore = false;
			}
			try {
				await mermaid.run({ nodes: group.nodes });
				group.wrappers.forEach((wrapper) => {
					const mermaidEl = wrapper.querySelector(".mermaid");
					if (mermaidEl?.querySelector('svg[aria-roledescription="error"], .error-icon')) {
						this.renderSyntaxErrorCard(wrapper, "Invalid Mermaid syntax.");
					}
					wrapper.dataset.rendered = "true";
					this.onWrapperReady?.(wrapper);
				});
			} catch {
				for (const wrapper of group.wrappers) {
					await this.renderSingleWrapper(wrapper);
				}
			}
		}

		if (needRestore) {
			this.configureMermaid(this.mermaidTheme, this.diagramStyle, this.mermaidSettings, { persist: false });
		}
	}

	async renderAllPending(container) {
		this.observer?.disconnect();
		const pending = Array.from(container.querySelectorAll('.diagram-wrapper[data-rendered="false"]'));
		if (pending.length > 0) {
			await this.renderWrappersBatch(pending);
		}
	}

	prepareWrapperForRerender(wrapper, direction) {
		const curH = wrapper.getBoundingClientRect().height;
		if (curH > 0) wrapper.style.minHeight = `${Math.round(curH)}px`;
		wrapper.classList.remove("has-diagram-error");
		const viewport = wrapper.querySelector(".diagram-viewport");
		let mermaidEl = wrapper.querySelector(".mermaid");
		if (!mermaidEl && viewport && wrapper._diagramCode) {
			viewport.innerHTML = `<div class="mermaid" id="mermaid-diagram-${Date.now()}-${wrapper._diagramIndex || 0}"></div>`;
			mermaidEl = viewport.querySelector(".mermaid");
		}
		if (!mermaidEl || !wrapper._diagramCode) return null;
		mermaidEl.removeAttribute("data-processed");
		mermaidEl.style.width = "";
		mermaidEl.style.height = "";
		mermaidEl.textContent = this.formatDiagramSource(wrapper._diagramCode, direction);
		if (/^\s*(?:%%\{[\s\S]*?\}%%\s*)*gantt\b/i.test(wrapper._diagramCode)) {
			mermaidEl.style.width = "1650px";
		}
		return mermaidEl;
	}

	async rerenderSingleWrapper(wrapper, mermaidTheme = this.mermaidTheme) {
		if (!wrapper) return;
		await loadMermaid();
		this.mermaidTheme = mermaidTheme;
		const eff = this.getEffectiveConfig(wrapper);
		wrapper.classList.toggle("has-custom-settings", eff.hasOverride);
		const mermaidEl = this.prepareWrapperForRerender(wrapper, eff.settings.direction);
		if (!mermaidEl) return;

		wrapper.dataset.rendered = "false";
		await this.renderSingleWrapper(wrapper);
	}

	async rerenderForTheme(container, mermaidTheme, { onlyInherited = false } = {}) {
		this.configureMermaid(mermaidTheme);
		if (!container) return;

		const renderedWrappers = Array.from(container.querySelectorAll('.diagram-wrapper[data-rendered="true"]'));
		if (renderedWrappers.length === 0 && !cachedMermaid) return;
		const mermaid = await loadMermaid();
		this.configureMermaid(mermaidTheme, this.diagramStyle, this.mermaidSettings, { persist: false });

		const pendingWrappers = Array.from(container.querySelectorAll('.diagram-wrapper[data-rendered="false"]'));
		pendingWrappers.forEach((wrapper) => {
			const eff = this.getEffectiveConfig(wrapper);
			if (onlyInherited && eff.hasOverride) return;
			const mermaidEl = wrapper.querySelector(".mermaid");
			if (mermaidEl && wrapper._diagramCode) {
				mermaidEl.textContent = this.formatDiagramSource(wrapper._diagramCode, eff.settings.direction);
			}
		});

		if (renderedWrappers.length === 0) return;

		const groups = new Map();
		renderedWrappers.forEach((wrapper) => {
			const eff = this.getEffectiveConfig(wrapper);
			if (onlyInherited && eff.hasOverride) return;
			wrapper.classList.toggle("has-custom-settings", eff.hasOverride);
			const mermaidEl = this.prepareWrapperForRerender(wrapper, eff.settings.direction);
			if (!mermaidEl) return;
			const sig = this.getConfigSignature(eff.style, eff.settings);
			if (!groups.has(sig)) {
				groups.set(sig, { eff, wrappers: [], nodes: [] });
			}
			const g = groups.get(sig);
			g.wrappers.push(wrapper);
			g.nodes.push(mermaidEl);
		});

		if (groups.size === 0) return;
		const globalSig = this.getConfigSignature(this.diagramStyle, this.mermaidSettings);
		let needRestore = false;

		for (const [sig, group] of groups.entries()) {
			if (sig !== globalSig) {
				this.configureMermaid(mermaidTheme, group.eff.style, group.eff.settings, { persist: false });
				needRestore = true;
			} else if (needRestore) {
				this.configureMermaid(mermaidTheme, this.diagramStyle, this.mermaidSettings, { persist: false });
				needRestore = false;
			}
			try {
				await mermaid.run({ nodes: group.nodes });
				group.wrappers.forEach((wrapper) => {
					const mermaidEl = wrapper.querySelector(".mermaid");
					if (mermaidEl?.querySelector('svg[aria-roledescription="error"], .error-icon')) {
						this.renderSyntaxErrorCard(wrapper, "Invalid Mermaid syntax.");
					}
					this.onWrapperReady?.(wrapper);
				});
			} catch (err) {
				console.warn("Mermaid theme re-render notice:", err);
				group.wrappers.forEach((wrapper) => this.onWrapperReady?.(wrapper));
			}
		}

		if (needRestore) {
			this.configureMermaid(mermaidTheme, this.diagramStyle, this.mermaidSettings, { persist: false });
		}
		renderedWrappers.forEach((wrapper) => {
			wrapper.style.minHeight = "";
		});
	}
}
