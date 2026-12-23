import { MDVMarkdownUtils } from "../core/markdown-utils.js";

/**
 * Makes Markdown task-list checkboxes interactive and syncs toggles back to Markdown source (SRP + DRY).
 */
export const TaskListEditor = Object.freeze({
	enhance(container, onToggle) {
		if (!container) return;
		const checkboxes = Array.from(container.querySelectorAll('li input[type="checkbox"]'));
		checkboxes.forEach((cb, index) => {
			cb.disabled = false;
			cb.removeAttribute("disabled");
			cb.classList.add("md-task-checkbox");
			cb.dataset.taskIndex = String(index);

			const li = cb.closest("li");
			if (li) {
				li.classList.add("md-task-item");
				li.classList.toggle("is-checked", cb.checked);
			}

			cb.addEventListener("change", () => {
				if (li) li.classList.toggle("is-checked", cb.checked);
				if (typeof onToggle === "function") {
					onToggle(index, cb.checked);
				}
			});
		});
	},

	updateMarkdownTask(markdownText, taskIndex, checked) {
		if (typeof markdownText !== "string" || taskIndex < 0) return markdownText;
		let currentTaskIdx = 0;
		let updated = false;

		const { eol, lines } = MDVMarkdownUtils.walkLinesOutsideFences(markdownText, (line, idx, inFence, allLines) => {
			if (inFence) return;
			const taskMatch = line.match(/^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\](?:\s.*|$))/);
			if (!taskMatch) return;
			if (currentTaskIdx === taskIndex) {
				allLines[idx] = `${taskMatch[1]}${checked ? "x" : " "}${taskMatch[3]}`;
				updated = true;
				return false;
			}
			currentTaskIdx++;
		});

		return updated ? lines.join(eol) : markdownText;
	}
});
