/**
 * Enhances native <select> elements in toolbars/panels with a themed,
 * font-accurate custom dropdown menu featuring a checkmark on the selected item.
 */
export class CustomSelectEnhancer {
	static enhanceAll(root = document) {
		const selects = root.querySelectorAll(".top-chrome select, .floating-panel select");
		selects.forEach((select) => CustomSelectEnhancer.enhance(select));

		if (!CustomSelectEnhancer._globalBound) {
			CustomSelectEnhancer._globalBound = true;
			document.addEventListener("click", (e) => {
				if (!e.target.closest(".mdv-select-wrap")) {
					CustomSelectEnhancer.closeAll();
				}
			});
			document.addEventListener("keydown", (e) => {
				if (e.key === "Escape") CustomSelectEnhancer.closeAll();
			});
		}
	}

	static closeAll(exceptWrap = null) {
		document.querySelectorAll(".mdv-select-wrap.open").forEach((wrap) => {
			if (wrap === exceptWrap) return;
			wrap.classList.remove("open");
			const btn = wrap.querySelector(".mdv-select-trigger");
			if (btn) btn.setAttribute("aria-expanded", "false");
		});
	}

	static enhance(select) {
		if (!select || select.dataset.mdvCustomSelect === "true") return;
		select.dataset.mdvCustomSelect = "true";

		const wrap = document.createElement("div");
		wrap.className = "mdv-select-wrap";
		if (select.className) {
			wrap.dataset.sourceClass = select.className;
		}
		select.parentNode?.insertBefore(wrap, select);
		wrap.appendChild(select);
		select.classList.add("mdv-native-select-hidden");
		select.tabIndex = -1;
		select.setAttribute("aria-hidden", "true");

		const trigger = document.createElement("button");
		trigger.type = "button";
		trigger.className = "mdv-select-trigger";
		trigger.setAttribute("aria-haspopup", "listbox");
		trigger.setAttribute("aria-expanded", "false");
		if (select.title) trigger.title = select.title;
		if (select.getAttribute("aria-label")) {
			trigger.setAttribute("aria-label", select.getAttribute("aria-label"));
		}

		const labelSpan = document.createElement("span");
		labelSpan.className = "mdv-select-label";
		const arrowSpan = document.createElement("span");
		arrowSpan.className = "mdv-select-arrow";
		arrowSpan.setAttribute("aria-hidden", "true");
		arrowSpan.textContent = "▾";
		trigger.append(labelSpan, arrowSpan);

		const menu = document.createElement("div");
		menu.className = "mdv-select-menu";
		menu.setAttribute("role", "listbox");

		wrap.append(trigger, menu);

		const syncOptions = () => {
			menu.innerHTML = "";
			const options = Array.from(select.options);
			const selectedOpt = options[select.selectedIndex] || options[0];
			labelSpan.textContent = selectedOpt ? selectedOpt.textContent : "";
			trigger.disabled = select.disabled;

			options.forEach((opt) => {
				const item = document.createElement("button");
				item.type = "button";
				item.className = "mdv-select-option";
				item.setAttribute("role", "option");
				const isSelected = opt.value === select.value;
				item.classList.toggle("is-selected", isSelected);
				item.setAttribute("aria-selected", String(isSelected));
				item.dataset.value = opt.value;

				const textSpan = document.createElement("span");
				textSpan.className = "mdv-select-option-text";
				textSpan.textContent = opt.textContent;

				const checkSpan = document.createElement("span");
				checkSpan.className = "mdv-select-option-check";
				checkSpan.setAttribute("aria-hidden", "true");
				checkSpan.textContent = "✓";

				item.append(textSpan, checkSpan);
				item.addEventListener("click", (e) => {
					e.stopPropagation();
					if (select.value !== opt.value) {
						select.value = opt.value;
						select.dispatchEvent(new Event("change", { bubbles: true }));
					}
					syncSelectionOnly();
					CustomSelectEnhancer.closeAll();
					trigger.focus();
				});
				menu.appendChild(item);
			});
		};

		const syncSelectionOnly = () => {
			const options = Array.from(select.options);
			const selectedOpt = options[select.selectedIndex] || options[0];
			labelSpan.textContent = selectedOpt ? selectedOpt.textContent : "";
			trigger.disabled = select.disabled;
			menu.querySelectorAll(".mdv-select-option").forEach((item) => {
				const active = item.dataset.value === select.value;
				item.classList.toggle("is-selected", active);
				item.setAttribute("aria-selected", String(active));
			});
		};

		trigger.addEventListener("click", (e) => {
			e.stopPropagation();
			if (select.disabled) return;
			const willOpen = !wrap.classList.contains("open");
			CustomSelectEnhancer.closeAll(willOpen ? wrap : null);
			wrap.classList.toggle("open", willOpen);
			trigger.setAttribute("aria-expanded", String(willOpen));
			if (willOpen) {
				syncSelectionOnly();
				const activeItem = menu.querySelector(".mdv-select-option.is-selected");
				activeItem?.scrollIntoView({ block: "nearest" });
			}
		});

		select.addEventListener("change", syncSelectionOnly);

		const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
		if (valueDesc?.get && valueDesc?.set) {
			Object.defineProperty(select, "value", {
				configurable: true,
				get() {
					return valueDesc.get.call(this);
				},
				set(val) {
					valueDesc.set.call(this, val);
					syncSelectionOnly();
				}
			});
		}

		// Watch for programmatic option population (e.g. populateSelect) or disabled changes
		const observer = new MutationObserver(() => syncOptions());
		observer.observe(select, { childList: true, attributes: true, attributeFilter: ["disabled"] });

		syncOptions();
	}
}
