/**
 * Handles A4 sheet DOM pagination, un-pagination, and viewport scaling (SRP).
 */
export class A4Paginator {
	constructor(elements = {}) {
		this.elements = elements;
	}

	setElements(elements) {
		this.elements = elements;
	}

	updateViewModeSlider(isA4View) {
		const slider = this.elements.viewModeSlider;
		if (!slider) return;
		const mode = isA4View ? "a4" : "web";
		slider.dataset.mode = mode;
		slider.querySelectorAll(".view-mode-btn").forEach((btn) => {
			btn.setAttribute("aria-checked", String(btn.dataset.mode === mode));
		});
	}

	applyPagination() {
		const { docContainer } = this.elements;
		if (!docContainer) return;

		this.removePagination();

		const nodes = Array.from(docContainer.childNodes);
		if (nodes.length === 0) return;

		docContainer.classList.add("a4-view-active");

		let pageNumber = 1;
		const createPage = () => {
			const page = document.createElement("div");
			page.className = "a4-page";
			page.setAttribute("data-page-number", `Page ${pageNumber++}`);
			docContainer.appendChild(page);
			return page;
		};

		let currentPage = createPage();
		const getPrintableBottom = (page) => {
			const padBottom = parseFloat(getComputedStyle(page).paddingBottom || "0");
			const showPageNums = docContainer.classList.contains("show-page-numbers");
			const safeFooterPx = showPageNums ? Math.max(padBottom, 46) : padBottom;
			return page.getBoundingClientRect().bottom - safeFooterPx;
		};
		const isOverflowing = (page) => {
			const last = page.lastElementChild;
			if (!last) return false;
			return last.getBoundingClientRect().bottom > getPrintableBottom(page) - 2;
		};

		for (let i = 0; i < nodes.length; i++) {
			const node = nodes[i];
			if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) {
				continue;
			}

			if (node.nodeType === Node.ELEMENT_NODE && node.classList?.contains("page-break")) {
				currentPage.appendChild(node);
				if (currentPage.children.length > 1 || currentPage.textContent.trim().length > 0) {
					currentPage = createPage();
				}
				continue;
			}

			if (node.nodeType === Node.ELEMENT_NODE && (node.classList?.contains("print-rotate-90") || node.classList?.contains("print-rotate-neg90"))) {
				if (node.classList.contains("has-custom-size")) {
					currentPage.appendChild(node);
					node._applySavedSize?.();
					if (!isOverflowing(currentPage)) {
						continue;
					}
					currentPage.removeChild(node);
				}
				if (currentPage.childNodes.length > 0) {
					currentPage = createPage();
				}
				currentPage.classList.add("a4-page-rotated-diagram");
				currentPage.appendChild(node);
				let nextIdx = i + 1;
				while (nextIdx < nodes.length && nodes[nextIdx].nodeType === Node.TEXT_NODE && !nodes[nextIdx].textContent.trim()) {
					nextIdx++;
				}
				const nextEl = nodes[nextIdx];
				if (nextEl?.nodeType === Node.ELEMENT_NODE && nextEl.classList?.contains("doc-caption")) {
					currentPage.appendChild(nextEl);
					i = nextIdx;
				}
				if (typeof node._applyFit === "function") {
					node._applyFit();
				}
				currentPage = createPage();
				continue;
			}

			if (node.nodeType === Node.ELEMENT_NODE && (node.tagName === "UL" || node.tagName === "OL")) {
				currentPage.appendChild(node);
				if (isOverflowing(currentPage)) {
					const items = Array.from(node.children);
					if (items.length > 1) {
						node.innerHTML = "";
						let activeList = node;
						for (const li of items) {
							activeList.appendChild(li);
							if (isOverflowing(currentPage)) {
								activeList.removeChild(li);

								const nestedList = Array.from(li.children).find((el) => el.tagName === "UL" || el.tagName === "OL");
								const nestedItems = nestedList ? Array.from(nestedList.children) : [];
								if (nestedList && nestedItems.length > 1) {
									nestedList.innerHTML = "";
									activeList.appendChild(li);
									if (!isOverflowing(currentPage)) {
										let activeNested = nestedList;
										let movedToNewPage = false;
										for (const subLi of nestedItems) {
											activeNested.appendChild(subLi);
											if (isOverflowing(currentPage)) {
												activeNested.removeChild(subLi);
												if (!movedToNewPage && activeNested.children.length === 0) {
													activeList.removeChild(li);
													if (activeList.children.length === 0 && currentPage.childNodes.length > 1) {
														currentPage.removeChild(activeList);
													}
													currentPage = createPage();
													if (activeList.children.length === 0) {
														currentPage.appendChild(activeList);
													} else {
														const contList = document.createElement(node.tagName);
														contList.className = node.className;
														contList.setAttribute("data-split-list", "true");
														currentPage.appendChild(contList);
														activeList = contList;
													}
													activeList.appendChild(li);
													activeNested.appendChild(subLi);
													movedToNewPage = true;
												} else {
													currentPage = createPage();
													const contList = document.createElement(node.tagName);
													contList.className = node.className;
													contList.setAttribute("data-split-list", "true");
													const contWrapperLi = document.createElement("li");
													contWrapperLi.setAttribute("data-split-nested-item", "true");
													contWrapperLi.style.listStyle = "none";
													const contNested = document.createElement(nestedList.tagName);
													contNested.className = nestedList.className;
													contNested.setAttribute("data-split-nested-list", "true");
													contWrapperLi.appendChild(contNested);
													contList.appendChild(contWrapperLi);
													currentPage.appendChild(contList);
													activeList = contList;
													activeNested = contNested;
													activeNested.appendChild(subLi);
													movedToNewPage = true;
												}
											}
										}
										continue;
									}
									activeList.removeChild(li);
									nestedItems.forEach((subLi) => nestedList.appendChild(subLi));
								}

								if (activeList.children.length === 0 && currentPage.childNodes.length > 1) {
									currentPage.removeChild(activeList);
								}
								currentPage = createPage();
								if (activeList.children.length === 0) {
									currentPage.appendChild(activeList);
								} else {
									const contList = document.createElement(node.tagName);
									contList.className = node.className;
									contList.setAttribute("data-split-list", "true");
									currentPage.appendChild(contList);
									activeList = contList;
								}
								activeList.appendChild(li);
							}
						}
					} else if (currentPage.childNodes.length > 1) {
						currentPage.removeChild(node);
						currentPage = createPage();
						currentPage.appendChild(node);
					}
				}
				continue;
			}

			if (node.nodeType === Node.ELEMENT_NODE && node.classList?.contains("table-scroll-wrap")) {
				const table = node.querySelector("table");
				currentPage.appendChild(node);
				if (table && isOverflowing(currentPage)) {
					const tbody = table.querySelector("tbody");
					const rows = tbody ? Array.from(tbody.children) : [];
					if (rows.length > 1) {
						const thead = table.querySelector("thead");
						tbody.innerHTML = "";
						let activeWrap = node;
						let activeTbody = tbody;
						for (const tr of rows) {
							activeTbody.appendChild(tr);
							if (isOverflowing(currentPage)) {
								activeTbody.removeChild(tr);
								if (activeTbody.children.length === 0 && currentPage.childNodes.length > 1) {
									currentPage.removeChild(activeWrap);
								}
								currentPage = createPage();
								if (activeTbody.children.length === 0) {
									currentPage.appendChild(activeWrap);
								} else {
									const contWrap = document.createElement("div");
									contWrap.className = "table-scroll-wrap";
									const contTable = document.createElement("table");
									contTable.setAttribute("data-split-table", "true");
									if (thead) contTable.appendChild(thead.cloneNode(true));
									const contTbody = document.createElement("tbody");
									contTable.appendChild(contTbody);
									contWrap.appendChild(contTable);
									currentPage.appendChild(contWrap);
									activeWrap = contWrap;
									activeTbody = contTbody;
								}
								activeTbody.appendChild(tr);
							}
						}
					} else if (currentPage.childNodes.length > 1) {
						currentPage.removeChild(node);
						currentPage = createPage();
						currentPage.appendChild(node);
					}
				}
				continue;
			}

			if (node.nodeType === Node.ELEMENT_NODE && node.classList?.contains("code-block-wrap")) {
				const pre = node.querySelector("pre");
				const codeEl = pre?.querySelector(":scope > code.code-lines-container");
				const rows = codeEl ? Array.from(codeEl.children) : [];
				currentPage.appendChild(node);
				if (codeEl && rows.length > 1 && isOverflowing(currentPage)) {
					let remaining = rows;
					let activeWrap = node;
					let activeContainer = codeEl;
					while (remaining.length > 0) {
						activeContainer.replaceChildren(...remaining);
						if (!isOverflowing(currentPage)) break;

						let low = 1;
						let high = remaining.length - 1;
						let best = 0;
						while (low <= high) {
							const mid = (low + high) >> 1;
							activeContainer.replaceChildren(...remaining.slice(0, mid));
							if (isOverflowing(currentPage)) {
								high = mid - 1;
							} else {
								best = mid;
								low = mid + 1;
							}
						}

						if (best === 0 && activeWrap === node && currentPage.childNodes.length > 1) {
							currentPage.removeChild(activeWrap);
							const prevEl = currentPage.lastElementChild;
							const keepWithNext = prevEl && /^H[1-6]$/.test(prevEl.tagName) && currentPage.childNodes.length > 1;
							if (keepWithNext) currentPage.removeChild(prevEl);
							currentPage = createPage();
							if (keepWithNext) currentPage.appendChild(prevEl);
							currentPage.appendChild(activeWrap);
							continue;
						}

						const take = Math.max(1, best);
						activeContainer.replaceChildren(...remaining.slice(0, take));
						remaining = remaining.slice(take);
						if (remaining.length === 0) break;

						currentPage = createPage();
						const contWrap = document.createElement("div");
						contWrap.className = node.className;
						contWrap.setAttribute("data-split-code", "true");
						if (node.dataset.codeTheme) contWrap.dataset.codeTheme = node.dataset.codeTheme;
						if (node.dataset.codeBg) contWrap.dataset.codeBg = node.dataset.codeBg;
						if (node.dataset.codeLang) contWrap.dataset.codeLang = node.dataset.codeLang;
						const contPre = pre.cloneNode(false);
						const contCode = codeEl.cloneNode(false);
						contPre.appendChild(contCode);
						contWrap.appendChild(contPre);
						currentPage.appendChild(contWrap);
						activeWrap = contWrap;
						activeContainer = contCode;
					}
				} else if (isOverflowing(currentPage) && currentPage.childNodes.length > 1) {
					currentPage.removeChild(node);
					const prevEl = currentPage.lastElementChild;
					const keepWithNext = prevEl && /^H[1-6]$/.test(prevEl.tagName) && currentPage.childNodes.length > 1;
					if (keepWithNext) currentPage.removeChild(prevEl);
					currentPage = createPage();
					if (keepWithNext) currentPage.appendChild(prevEl);
					currentPage.appendChild(node);
				}
				continue;
			}

			if (node.nodeType === Node.ELEMENT_NODE && node.tagName === "P") {
				currentPage.appendChild(node);
				if (isOverflowing(currentPage)) {
					const units = this.flattenParagraphUnits(node);
					if (units.length > 1) {
						let remaining = units;
						let activeP = node;
						while (remaining.length > 0) {
							this.populateParagraphFromUnits(activeP, remaining);
							if (!isOverflowing(currentPage)) break;

							let low = 1;
							let high = remaining.length - 1;
							let best = 0;
							while (low <= high) {
								const mid = (low + high) >> 1;
								this.populateParagraphFromUnits(activeP, remaining.slice(0, mid));
								if (isOverflowing(currentPage)) {
									high = mid - 1;
								} else {
									best = mid;
									low = mid + 1;
								}
							}

							if (best === 0) {
								if (currentPage.childNodes.length > 1) {
									currentPage.removeChild(activeP);
									const prevEl = currentPage.lastElementChild;
									const keepWithNext =
										activeP === node &&
										prevEl &&
										/^H[1-6]$/.test(prevEl.tagName) &&
										currentPage.childNodes.length > 1;
									if (keepWithNext) currentPage.removeChild(prevEl);
									currentPage = createPage();
									if (keepWithNext) currentPage.appendChild(prevEl);
									currentPage.appendChild(activeP);
									continue;
								}
								this.populateParagraphFromUnits(activeP, remaining);
								break;
							}

							this.populateParagraphFromUnits(activeP, remaining.slice(0, best));
							remaining = remaining.slice(best);
							while (remaining.length > 0 && remaining[0].type === "text" && !remaining[0].value.trim()) {
								remaining.shift();
							}
							if (remaining.length === 0) break;

							currentPage = createPage();
							const contP = document.createElement("p");
							contP.className = node.className;
							contP.setAttribute("data-split-p", "true");
							currentPage.appendChild(contP);
							activeP = contP;
						}
					} else if (currentPage.childNodes.length > 1) {
						currentPage.removeChild(node);
						const prevEl = currentPage.lastElementChild;
						const keepWithNext = prevEl && /^H[1-6]$/.test(prevEl.tagName) && currentPage.childNodes.length > 1;
						if (keepWithNext) currentPage.removeChild(prevEl);
						currentPage = createPage();
						if (keepWithNext) currentPage.appendChild(prevEl);
						currentPage.appendChild(node);
					}
				}
				continue;
			}

			if (node.nodeType === Node.ELEMENT_NODE && node.classList?.contains("diagram-wrapper")) {
				const svg = node.querySelector("svg");
				const img = node.querySelector(".image-stage img");
				if (svg) svg.style.removeProperty("max-height");
				if (img) img.style.removeProperty("max-height");
			}

			currentPage.appendChild(node);

			if (node.nodeType === Node.ELEMENT_NODE && node.classList?.contains("diagram-wrapper") && typeof node._applyFit === "function") {
				node._applyFit();
			}

			if (isOverflowing(currentPage) && currentPage.childNodes.length > 1) {
				currentPage.removeChild(node);
				const prevEl = currentPage.lastElementChild;
				const keepWithNext = prevEl && /^H[1-6]$/.test(prevEl.tagName) && currentPage.childNodes.length > 1;
				if (keepWithNext) {
					currentPage.removeChild(prevEl);
				}
				currentPage = createPage();
				if (keepWithNext) {
					currentPage.appendChild(prevEl);
				}
				currentPage.appendChild(node);
			}

			if (
				node.nodeType === Node.ELEMENT_NODE &&
				node.classList?.contains("diagram-wrapper") &&
				isOverflowing(currentPage)
			) {
				if (typeof node._applyFit === "function") {
					node._applyFit();
				}
				if (isOverflowing(currentPage)) {
					const maxBottom = getPrintableBottom(currentPage);
					const overflowPx = node.getBoundingClientRect().bottom - maxBottom;
					const svg = node.querySelector("svg");
					const img = node.querySelector(".image-stage img");
					if (svg) {
						const curSvgH = svg.getBoundingClientRect().height;
						const availH = Math.max(120, curSvgH - overflowPx - 12);
						svg.style.maxHeight = `${availH}px`;
					} else if (img) {
						const curImgH = img.getBoundingClientRect().height;
						const availH = Math.max(120, curImgH - overflowPx - 12);
						img.style.maxHeight = `${availH}px`;
						img.style.width = "auto";
						img.style.height = "auto";
						const stage = node.querySelector(".image-stage");
						if (stage) {
							stage.style.width = "auto";
							stage.style.height = "auto";
						}
					}
				}
			}
		}

		const pages = Array.from(docContainer.querySelectorAll(":scope > .a4-page"));
		let visiblePageNum = 1;
		for (const page of pages) {
			if (page.childNodes.length === 0) {
				page.remove();
				continue;
			}
			const allSkipped = Array.from(page.children).every((el) => el.classList?.contains("print-skip"));
			page.classList.toggle("a4-page-empty-in-print", allSkipped);
			const pageNum = visiblePageNum++;
			page.setAttribute("data-page-number", `Page ${pageNum}`);

			const shell = document.createElement("div");
			shell.className = "a4-page-shell";
			const bookmark = document.createElement("div");
			bookmark.className = "a4-bookmark-tab";
			bookmark.setAttribute("aria-hidden", "true");
			bookmark.textContent = `Page ${pageNum}`;
			page.replaceWith(shell);
			shell.appendChild(page);
			shell.appendChild(bookmark);
		}
		this.fitPagesToViewport(true);
	}

	fitPagesToViewport(isA4View) {
		const { docContainer } = this.elements;
		if (!docContainer || !isA4View) return;
		const shells = docContainer.querySelectorAll(":scope > .a4-page-shell");
		if (shells.length === 0) return;

		const availableWidth = docContainer.clientWidth - 24;
		shells.forEach((shell) => {
			const page = shell.querySelector(".a4-page");
			if (!page) return;
			page.style.transform = "";
			page.style.transformOrigin = "";
			shell.style.width = "";
			shell.style.height = "";

			const pageW = page.offsetWidth;
			const pageH = page.offsetHeight;
			if (pageW > 0 && availableWidth > 0 && pageW > availableWidth) {
				const scale = Math.max(0.25, availableWidth / pageW);
				page.style.transformOrigin = "top left";
				page.style.transform = `scale(${scale.toFixed(4)})`;
				shell.style.width = `${Math.round(pageW * scale)}px`;
				shell.style.height = `${Math.round(pageH * scale)}px`;
			}
		});
	}

	removePagination() {
		const { docContainer } = this.elements;
		if (!docContainer) return;

		docContainer.classList.remove("a4-view-active");
		const shells = Array.from(docContainer.querySelectorAll(":scope > .a4-page-shell"));
		shells.forEach((shell) => {
			const page = shell.querySelector(".a4-page");
			if (page) shell.replaceWith(page);
			else shell.remove();
		});

		const pages = Array.from(docContainer.querySelectorAll(":scope > .a4-page"));
		if (pages.length === 0) return;

		const fragment = document.createDocumentFragment();
		for (const page of pages) {
			while (page.firstChild) {
				const child = page.firstChild;
				if (
					child.nodeType === Node.ELEMENT_NODE &&
					child.getAttribute("data-split-list") === "true" &&
					fragment.lastElementChild?.tagName === child.tagName
				) {
					while (child.firstChild) {
						const item = child.firstChild;
						if (item.nodeType === Node.ELEMENT_NODE && item.getAttribute("data-split-nested-item") === "true") {
							const splitNested = item.querySelector("[data-split-nested-list='true']");
							const prevLi = fragment.lastElementChild.lastElementChild;
							const prevNested = prevLi ? Array.from(prevLi.children).find((el) => el.tagName === splitNested?.tagName) : null;
							if (splitNested && prevNested) {
								while (splitNested.firstChild) {
									prevNested.appendChild(splitNested.firstChild);
								}
								item.remove();
								continue;
							}
						}
						fragment.lastElementChild.appendChild(item);
					}
					child.remove();
				} else if (
					child.nodeType === Node.ELEMENT_NODE &&
					child.classList?.contains("table-scroll-wrap") &&
					child.querySelector("table[data-split-table='true']") &&
					fragment.lastElementChild?.classList?.contains("table-scroll-wrap")
				) {
					const prevTbody = fragment.lastElementChild.querySelector("table tbody");
					const splitRows = child.querySelectorAll("table tbody tr");
					if (prevTbody) {
						splitRows.forEach((tr) => prevTbody.appendChild(tr));
					}
					child.remove();
				} else if (
					child.nodeType === Node.ELEMENT_NODE &&
					child.classList?.contains("code-block-wrap") &&
					child.getAttribute("data-split-code") === "true" &&
					fragment.lastElementChild?.classList?.contains("code-block-wrap")
				) {
					const prevContainer = fragment.lastElementChild.querySelector(".code-lines-container");
					const splitRows = child.querySelectorAll(".code-lines-container > .code-line-row");
					if (prevContainer) {
						splitRows.forEach((row) => prevContainer.appendChild(row));
					}
					child.remove();
				} else if (
					child.nodeType === Node.ELEMENT_NODE &&
					child.tagName === "P" &&
					child.getAttribute("data-split-p") === "true" &&
					fragment.lastElementChild?.tagName === "P"
				) {
					const prevP = fragment.lastElementChild;
					const prevText = prevP.textContent || "";
					const nextText = child.textContent || "";
					if (prevText && nextText && !/\s$/.test(prevText) && !/^\s/.test(nextText)) {
						prevP.appendChild(document.createTextNode(" "));
					}
					while (child.firstChild) {
						prevP.appendChild(child.firstChild);
					}
					child.remove();
				} else {
					fragment.appendChild(child);
				}
			}
			page.remove();
		}
		docContainer.appendChild(fragment);
	}

	flattenParagraphUnits(el, wrappers = []) {
		const units = [];
		for (const child of Array.from(el.childNodes)) {
			if (child.nodeType === Node.TEXT_NODE) {
				const parts = child.textContent.match(/\S+\s*|\s+/g) || [];
				for (const part of parts) {
					units.push({ type: "text", value: part, wrappers });
				}
			} else if (
				child.nodeType === Node.ELEMENT_NODE &&
				/^(STRONG|B|EM|I|U|S|MARK|SMALL)$/.test(child.tagName) &&
				!child.classList?.contains("katex")
			) {
				units.push(...this.flattenParagraphUnits(child, [...wrappers, child]));
			} else {
				units.push({ type: "node", value: child, wrappers });
			}
		}
		return units;
	}

	populateParagraphFromUnits(p, units) {
		p.innerHTML = "";
		let openWrappers = [];
		let openEls = [];

		for (const unit of units) {
			let commonLen = 0;
			while (
				commonLen < openWrappers.length &&
				commonLen < unit.wrappers.length &&
				openWrappers[commonLen] === unit.wrappers[commonLen]
			) {
				commonLen++;
			}
			openWrappers = openWrappers.slice(0, commonLen);
			openEls = openEls.slice(0, commonLen);

			let container = commonLen > 0 ? openEls[commonLen - 1] : p;
			for (let w = commonLen; w < unit.wrappers.length; w++) {
				const clone = unit.wrappers[w].cloneNode(false);
				container.appendChild(clone);
				openWrappers.push(unit.wrappers[w]);
				openEls.push(clone);
				container = clone;
			}

			if (unit.type === "text") {
				if (container.lastChild && container.lastChild.nodeType === Node.TEXT_NODE) {
					container.lastChild.textContent += unit.value;
				} else {
					container.appendChild(document.createTextNode(unit.value));
				}
			} else {
				container.appendChild(unit.value);
			}
		}
	}
}
