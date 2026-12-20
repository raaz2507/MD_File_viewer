/**
 * Applies RoughJS hand-drawn sketch styling to rendered Mermaid SVGs (SRP).
 */
window.DiagramSketchStyler = Object.freeze({
	apply(svg) {
		if (!svg || svg.dataset.roughApplied === "true" || typeof window.rough === "undefined") return;
		svg.dataset.roughApplied = "true";

		const rc = window.rough.svg(svg);
		const shapes = Array.from(svg.querySelectorAll("rect, circle, ellipse, line, polygon, polyline, path"));

		shapes.forEach((el) => {
			if (el.closest("defs, marker, clipPath, mask, pattern")) return;
			const cs = getComputedStyle(el);
			if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return;

			const rawFill = cs.fill && cs.fill !== "none" && cs.fill !== "transparent" && cs.fill !== "rgba(0, 0, 0, 0)" ? cs.fill : null;
			const rawStroke = cs.stroke && cs.stroke !== "none" && cs.stroke !== "transparent" && cs.stroke !== "rgba(0, 0, 0, 0)" ? cs.stroke : null;
			if (!rawFill && !rawStroke) return;

			const strokeW = parseFloat(cs.strokeWidth) || 1.4;
			const isEdge = !rawFill && Boolean(rawStroke);
			const opts = {
				seed: 42,
				roughness: isEdge ? 1.15 : 1.35,
				bowing: isEdge ? 1.0 : 1.15,
				stroke: rawStroke || "none",
				strokeWidth: Math.max(1.2, strokeW),
				fill: rawFill || undefined,
				fillStyle: "hachure",
				hachureAngle: -41,
				hachureGap: 7,
				fillWeight: 0.65
			};
			if (cs.strokeDasharray && cs.strokeDasharray !== "none") {
				const dash = cs.strokeDasharray.split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n) && n > 0);
				if (dash.length) opts.strokeLineDash = dash;
			}

			let roughNode = null;
			const tag = el.tagName.toLowerCase();
			try {
				if (tag === "rect") {
					const x = parseFloat(el.getAttribute("x")) || 0;
					const y = parseFloat(el.getAttribute("y")) || 0;
					const w = parseFloat(el.getAttribute("width")) || 0;
					const h = parseFloat(el.getAttribute("height")) || 0;
					if (w <= 0 || h <= 0) return;
					roughNode = rc.rectangle(x, y, w, h, opts);
				} else if (tag === "circle") {
					const cx = parseFloat(el.getAttribute("cx")) || 0;
					const cy = parseFloat(el.getAttribute("cy")) || 0;
					const r = parseFloat(el.getAttribute("r")) || 0;
					if (r <= 0) return;
					roughNode = rc.circle(cx, cy, r * 2, opts);
				} else if (tag === "ellipse") {
					const cx = parseFloat(el.getAttribute("cx")) || 0;
					const cy = parseFloat(el.getAttribute("cy")) || 0;
					const rx = parseFloat(el.getAttribute("rx")) || 0;
					const ry = parseFloat(el.getAttribute("ry")) || 0;
					if (rx <= 0 || ry <= 0) return;
					roughNode = rc.ellipse(cx, cy, rx * 2, ry * 2, opts);
				} else if (tag === "line") {
					const x1 = parseFloat(el.getAttribute("x1")) || 0;
					const y1 = parseFloat(el.getAttribute("y1")) || 0;
					const x2 = parseFloat(el.getAttribute("x2")) || 0;
					const y2 = parseFloat(el.getAttribute("y2")) || 0;
					roughNode = rc.line(x1, y1, x2, y2, opts);
				} else if (tag === "polygon" || tag === "polyline") {
					const ptsAttr = (el.getAttribute("points") || "").trim();
					const nums = ptsAttr.split(/[\s,]+/).map(Number).filter(Number.isFinite);
					const pts = [];
					for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
					if (pts.length < 2) return;
					roughNode = tag === "polygon" ? rc.polygon(pts, opts) : rc.linearPath(pts, opts);
				} else if (tag === "path") {
					const d = el.getAttribute("d");
					if (!d) return;
					roughNode = rc.path(d, opts);
				}
			} catch {
				return;
			}

			if (!roughNode) return;
			const transform = el.getAttribute("transform");
			if (transform) roughNode.setAttribute("transform", transform);
			if (cs.opacity && cs.opacity !== "1") roughNode.style.opacity = cs.opacity;

			const markerEnd = el.getAttribute("marker-end") || (cs.markerEnd && cs.markerEnd !== "none" ? cs.markerEnd : "");
			const markerStart = el.getAttribute("marker-start") || (cs.markerStart && cs.markerStart !== "none" ? cs.markerStart : "");
			if (markerEnd || markerStart) {
				const strokePath = roughNode.querySelector("path:last-of-type") || roughNode.querySelector("path");
				if (strokePath) {
					if (markerEnd) strokePath.setAttribute("marker-end", markerEnd);
					if (markerStart) strokePath.setAttribute("marker-start", markerStart);
				}
			}

			el.replaceWith(roughNode);
		});
	}
});
