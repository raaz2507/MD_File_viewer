/**
 * Enables interactive drag-and-drop node repositioning and edge/label rerouting on Mermaid SVGs (SRP).
 */
export class DiagramNodeMover {
	constructor(layoutStore) {
		this.layoutStore = layoutStore;
		this.nodeSelector = 'g.node, g[id^="entity-"], g.classGroup, g.statediagram-state, g.mindmap-node';
	}

	init(wrapper, svg) {
		const btnMove = wrapper.querySelector(".btn-move-nodes");
		const btnReset = wrapper.querySelector(".btn-reset-layout");
		if (!btnMove || !svg) return;

		const diagramIdx = wrapper._diagramIndex ?? 0;
		const perDiagramSlider = wrapper.querySelector(".diagram-layout-slider");
		let localLayoutMode = this.layoutStore.layoutMode;
		let offsets = this.layoutStore.loadDiagramOffsets(diagramIdx);
		let topology = null;

		const updatePerDiagramSliderUI = () => {
			if (!perDiagramSlider) return;
			perDiagramSlider.dataset.layoutMode = localLayoutMode;
			perDiagramSlider.querySelectorAll(".view-mode-btn").forEach((b) => {
				b.setAttribute("aria-checked", String(b.dataset.layoutMode === localLayoutMode));
			});
		};
		updatePerDiagramSliderUI();

		const getBoxInSvg = (el) => {
			try {
				const b = el.getBBox();
				const ctm = el.getCTM();
				const svgCtm = svg.getCTM();
				if (!ctm || !svgCtm) {
					return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
				}
				const m = svgCtm.inverse().multiply(ctm);
				const x1 = m.a * b.x + m.c * b.y + m.e;
				const y1 = m.b * b.x + m.d * b.y + m.f;
				const x2 = m.a * (b.x + b.width) + m.c * (b.y + b.height) + m.e;
				const y2 = m.b * (b.x + b.width) + m.d * (b.y + b.height) + m.f;
				const x = Math.min(x1, x2);
				const y = Math.min(y1, y2);
				const w = Math.abs(x2 - x1);
				const h = Math.abs(y2 - y1);
				return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
			} catch {
				return null;
			}
		};

		const parentDeltaToSvg = (el, dx, dy) => {
			const parentCtm = el.parentElement?.getCTM();
			const svgCtm = svg.getCTM();
			if (!parentCtm || !svgCtm) return { dx, dy };
			const m = svgCtm.inverse().multiply(parentCtm);
			return {
				dx: m.a * dx + m.c * dy,
				dy: m.b * dx + m.d * dy
			};
		};

		const buildTopology = () => {
			if (topology) return topology;
			const rawNodes = Array.from(svg.querySelectorAll(this.nodeSelector)).filter((el) => {
				return !el.parentElement?.closest(this.nodeSelector);
			});
			const nodes = [];
			const nodeMap = new Map();
			rawNodes.forEach((el, idx) => {
				const id = el.getAttribute("data-id") || el.getAttribute("id") || `node-${idx}`;
				const origBox = getBoxInSvg(el);
				if (!origBox) return;
				const node = {
					id,
					el,
					origTransform: el.getAttribute("transform") || "",
					origBox,
					currentBox: { ...origBox }
				};
				nodes.push(node);
				nodeMap.set(id, node);
			});

			const distToBox = (pt, box) => {
				const dx = Math.max(box.x - pt.x, 0, pt.x - (box.x + box.w));
				const dy = Math.max(box.y - pt.y, 0, pt.y - (box.y + box.h));
				return Math.hypot(dx, dy);
			};

			const findNearestNode = (pt) => {
				let best = null;
				let bestD = 36;
				for (const n of nodes) {
					const d = distToBox(pt, n.origBox);
					if (d < bestD) {
						bestD = d;
						best = n;
					}
				}
				return best;
			};

			const svgCtmInv = svg.getCTM()?.inverse();
			const toSvgPt = (el, p) => {
				const ctm = el.getCTM();
				if (!ctm || !svgCtmInv) return { x: p.x, y: p.y };
				const m = svgCtmInv.multiply(ctm);
				return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
			};
			const fromSvgPt = (targetEl, p) => {
				const ctm = targetEl?.getCTM();
				const svgCtm = svg.getCTM();
				if (!ctm || !svgCtm) return { x: p.x, y: p.y };
				const m = ctm.inverse().multiply(svgCtm);
				return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
			};

			const labelEls = Array.from(svg.querySelectorAll("g.edgeLabel, g.relationshipLabel"));
			const labels = labelEls.map((el) => ({ el, box: getBoxInSvg(el), origTransform: el.getAttribute("transform") || "", used: false })).filter((l) => l.box);

			const edgePaths = Array.from(svg.querySelectorAll("path")).filter((p) => {
				if (p.closest(`defs, marker, clipPath, mask, pattern, g.cluster, ${this.nodeSelector}`)) return false;
				const cs = getComputedStyle(p);
				if (cs.display === "none" || cs.visibility === "hidden") return false;
				return Boolean(cs.stroke && cs.stroke !== "none" && cs.stroke !== "transparent");
			});

			const edges = [];
			const edgePathSet = new Set();
			edgePaths.forEach((path) => {
				try {
					const total = path.getTotalLength();
					if (!Number.isFinite(total) || total < 4) return;
					const p0 = toSvgPt(path, path.getPointAtLength(0));
					const p1 = toSvgPt(path, path.getPointAtLength(total));
					const pBeforeEnd = toSvgPt(path, path.getPointAtLength(Math.max(0, total - 8)));
					const mid = toSvgPt(path, path.getPointAtLength(total / 2));
					const fromNode = findNearestNode(p0);
					const toNode = findNearestNode(p1);
					if (!fromNode || !toNode || fromNode === toNode) return;

					let bestLabel = null;
					let bestLabelDist = 60;
					for (const lbl of labels) {
						if (lbl.used) continue;
						const d = Math.hypot(lbl.box.cx - mid.x, lbl.box.cy - mid.y);
						if (d < bestLabelDist) {
							bestLabelDist = d;
							bestLabel = lbl;
						}
					}
					if (bestLabel) bestLabel.used = true;

					edgePathSet.add(path);
					edges.push({
						path,
						fromNode,
						toNode,
						origD: path.getAttribute("d") || "",
						origP0: p0,
						origP1: p1,
						origAngle: Math.atan2(p1.y - pBeforeEnd.y, p1.x - pBeforeEnd.x) * 180 / Math.PI,
						origMid: mid,
						label: bestLabel,
						endArrow: null
					});
				} catch {
					// Ignore non-measurable paths.
				}
			});

			// Attach standalone arrowhead elements (e.g. Mermaid v11 separate <path>/<polygon> arrows)
			const arrowCandidates = Array.from(svg.querySelectorAll("path, polygon")).filter((el) => {
				if (edgePathSet.has(el)) return false;
				if (el.closest(`defs, marker, clipPath, mask, pattern, g.cluster, ${this.nodeSelector}`)) return false;
				const box = getBoxInSvg(el);
				return box && box.w > 0 && box.h > 0 && box.w <= 28 && box.h <= 28;
			}).map((el) => ({
				el,
				box: getBoxInSvg(el),
				origTransform: el.getAttribute("transform") || "",
				used: false
			}));

			edges.forEach((edge) => {
				let bestArrow = null;
				let bestDist = 28;
				for (const arr of arrowCandidates) {
					if (arr.used) continue;
					const d = Math.hypot(arr.box.cx - edge.origP1.x, arr.box.cy - edge.origP1.y);
					if (d < bestDist) {
						bestDist = d;
						bestArrow = arr;
					}
				}
				if (bestArrow) {
					bestArrow.used = true;
					edge.endArrow = bestArrow;
				}
			});

			topology = { nodes, nodeMap, edges, fromSvgPt };
			return topology;
		};

		const boxBorderPoint = (box, targetX, targetY) => {
			const vx = targetX - box.cx;
			const vy = targetY - box.cy;
			if (Math.abs(vx) < 0.01 && Math.abs(vy) < 0.01) {
				return { x: box.cx, y: box.cy };
			}
			const hw = Math.max(1, box.w / 2);
			const hh = Math.max(1, box.h / 2);
			const scale = 1 / Math.max(Math.abs(vx) / hw, Math.abs(vy) / hh);
			return {
				x: box.cx + vx * scale,
				y: box.cy + vy * scale
			};
		};

		const applyAllOffsets = () => {
			const hasOffsets = Object.keys(offsets).length > 0;
			if (btnReset) btnReset.hidden = !hasOffsets;
			const effectiveOffsets = localLayoutMode === "custom" ? offsets : {};
			const hasEffective = Object.keys(effectiveOffsets).length > 0;
			if (!hasEffective && !topology) return;

			const topo = buildTopology();
			topo.nodes.forEach((node) => {
				const off = effectiveOffsets[node.id];
				const dx = off?.dx || 0;
				const dy = off?.dy || 0;
				if (dx !== 0 || dy !== 0) {
					node.el.setAttribute("transform", `translate(${dx}, ${dy}) ${node.origTransform}`.trim());
				} else if (node.origTransform) {
					node.el.setAttribute("transform", node.origTransform);
				} else {
					node.el.removeAttribute("transform");
				}
				const svgDelta = parentDeltaToSvg(node.el, dx, dy);
				node.currentBox = {
					x: node.origBox.x + svgDelta.dx,
					y: node.origBox.y + svgDelta.dy,
					w: node.origBox.w,
					h: node.origBox.h,
					cx: node.origBox.cx + svgDelta.dx,
					cy: node.origBox.cy + svgDelta.dy
				};
			});

			topo.edges.forEach((edge) => {
				const fOff = effectiveOffsets[edge.fromNode.id];
				const tOff = effectiveOffsets[edge.toNode.id];
				if (!fOff && !tOff) {
					edge.path.setAttribute("d", edge.origD);
					if (edge.label) {
						if (edge.label.origTransform) edge.label.el.setAttribute("transform", edge.label.origTransform);
						else edge.label.el.removeAttribute("transform");
					}
					if (edge.endArrow) {
						if (edge.endArrow.origTransform) edge.endArrow.el.setAttribute("transform", edge.endArrow.origTransform);
						else edge.endArrow.el.removeAttribute("transform");
					}
					return;
				}
				const a = edge.fromNode.currentBox;
				const b = edge.toNode.currentBox;
				const startPt = boxBorderPoint(a, b.cx, b.cy);
				const endPt = boxBorderPoint(b, a.cx, a.cy);
				const dcx = endPt.x - startPt.x;
				const dcy = endPt.y - startPt.y;
				let cx1, cy1, cx2, cy2;
				if (Math.abs(dcx) >= Math.abs(dcy)) {
					const mx = (startPt.x + endPt.x) / 2;
					cx1 = mx; cy1 = startPt.y; cx2 = mx; cy2 = endPt.y;
				} else {
					const my = (startPt.y + endPt.y) / 2;
					cx1 = startPt.x; cy1 = my; cx2 = endPt.x; cy2 = my;
				}
				const lp0 = topo.fromSvgPt(edge.path.parentElement, startPt);
				const lc1 = topo.fromSvgPt(edge.path.parentElement, { x: cx1, y: cy1 });
				const lc2 = topo.fromSvgPt(edge.path.parentElement, { x: cx2, y: cy2 });
				const lp1 = topo.fromSvgPt(edge.path.parentElement, endPt);
				edge.path.setAttribute("d", `M ${lp0.x.toFixed(1)},${lp0.y.toFixed(1)} C ${lc1.x.toFixed(1)},${lc1.y.toFixed(1)} ${lc2.x.toFixed(1)},${lc2.y.toFixed(1)} ${lp1.x.toFixed(1)},${lp1.y.toFixed(1)}`);
				if (edge.label) {
					const nmx = (startPt.x + endPt.x) / 2;
					const nmy = (startPt.y + endPt.y) / 2;
					const lblDelta = parentDeltaToSvg(edge.label.el, 1, 0);
					const scale = Math.hypot(lblDelta.dx, lblDelta.dy) || 1;
					const ldx = (nmx - edge.origMid.x) / scale;
					const ldy = (nmy - edge.origMid.y) / scale;
					edge.label.el.setAttribute("transform", `translate(${ldx.toFixed(1)}, ${ldy.toFixed(1)}) ${edge.label.origTransform}`.trim());
				}
				if (edge.endArrow) {
					const arr = edge.endArrow;
					const arrParent = arr.el.parentElement || svg;
					const newAngle = Math.atan2(endPt.y - cy2 || endPt.y - startPt.y, endPt.x - cx2 || endPt.x - startPt.x) * 180 / Math.PI;
					const dAngle = newAngle - edge.origAngle;
					const origLocal = topo.fromSvgPt(arrParent, { x: arr.box.cx, y: arr.box.cy });
					const targetLocal = topo.fromSvgPt(arrParent, endPt);
					const adx = targetLocal.x - origLocal.x;
					const ady = targetLocal.y - origLocal.y;
					arr.el.setAttribute("transform", `translate(${adx.toFixed(1)}, ${ady.toFixed(1)}) rotate(${dAngle.toFixed(1)}, ${origLocal.x.toFixed(1)}, ${origLocal.y.toFixed(1)}) ${arr.origTransform}`.trim());
				}
			});
		};

		if (Object.keys(offsets).length > 0) {
			applyAllOffsets();
		}

		btnMove.addEventListener("click", () => {
			const active = wrapper.classList.toggle("move-mode-active");
			btnMove.classList.toggle("active", active);
			btnMove.setAttribute("aria-pressed", String(active));
			if (active) buildTopology();
		});

		btnReset?.addEventListener("click", () => {
			offsets = {};
			this.layoutStore.saveDiagramOffsets(diagramIdx, offsets);
			applyAllOffsets();
		});

		wrapper._reloadSavedOffsets = () => {
			offsets = this.layoutStore.loadDiagramOffsets(diagramIdx);
			applyAllOffsets();
		};
		wrapper._setDiagramLayoutMode = (mode) => {
			localLayoutMode = mode === "default" ? "default" : "custom";
			updatePerDiagramSliderUI();
			applyAllOffsets();
		};
		perDiagramSlider?.querySelectorAll(".view-mode-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				const next = btn.dataset.layoutMode === "default" ? "default" : "custom";
				if (next === localLayoutMode) return;
				wrapper._setDiagramLayoutMode(next);
			});
		});

		let activeNode = null;
		let dragStartLocal = null;
		let startNodeOffset = { dx: 0, dy: 0 };

		const clientToNodeParent = (nodeEl, cx, cy) => {
			const refEl = nodeEl?.parentElement || svg;
			const ctm = refEl.getScreenCTM?.() || svg.getScreenCTM();
			if (!ctm) return { x: cx, y: cy };
			const pt = svg.createSVGPoint();
			pt.x = cx;
			pt.y = cy;
			return pt.matrixTransform(ctm.inverse());
		};

		const findOutermostNode = (target, topo) => {
			let cur = target.closest?.(this.nodeSelector);
			while (cur) {
				const found = topo.nodes.find((n) => n.el === cur);
				if (found) return found;
				cur = cur.parentElement?.closest?.(this.nodeSelector) || null;
			}
			return null;
		};

		svg.addEventListener("pointerdown", (e) => {
			if ((e.pointerType === "mouse" && e.button !== 0) || !wrapper.classList.contains("move-mode-active")) return;
			const topo = buildTopology();
			const node = findOutermostNode(e.target, topo);
			if (!node) return;
			e.preventDefault();
			e.stopPropagation();
			if (localLayoutMode !== "custom") {
				localLayoutMode = "custom";
				updatePerDiagramSliderUI();
			}
			activeNode = node;
			dragStartLocal = clientToNodeParent(node.el, e.clientX, e.clientY);
			startNodeOffset = { ...(offsets[node.id] || { dx: 0, dy: 0 }) };
		});

		window.addEventListener("pointermove", (e) => {
			if (!activeNode || !dragStartLocal) return;
			const cur = clientToNodeParent(activeNode.el, e.clientX, e.clientY);
			const dx = Math.round(startNodeOffset.dx + (cur.x - dragStartLocal.x));
			const dy = Math.round(startNodeOffset.dy + (cur.y - dragStartLocal.y));
			if (dx === 0 && dy === 0) delete offsets[activeNode.id];
			else offsets[activeNode.id] = { dx, dy };
			applyAllOffsets();
		});

		const finishNodeDrag = () => {
			if (!activeNode) return;
			activeNode = null;
			dragStartLocal = null;
			this.layoutStore.saveDiagramOffsets(diagramIdx, offsets);
		};
		window.addEventListener("pointerup", finishNodeDrag);
		window.addEventListener("pointercancel", finishNodeDrag);
	}
}
