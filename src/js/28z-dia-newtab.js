  // ---------- Dia-style new tab page (32-dia-newtab.css, zia.newtab.dia-style)
  // Rendered inside each new tab's .browserStack so it sits directly over Zen's
  // translucent theme backdrop, plays a smooth Dia-style opening wash on the
  // background, respects Mini Zia's squircle/rounded toggle, and provides a
  // dedicated Google Search box with live Google autocomplete (no AI chat).
  const DIA_NEWTAB_URIS = new Set(["about:newtab", "about:home"]);
  const GOOGLE_SEARCH_URL = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  const GOOGLE_SUGGEST_URL = (q) => `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(q)}`;
  const DIA_NEWTAB_ANIM_MS = 1100;
  const DIA_NEWTAB_MAX_SUGGESTIONS = 5;
  const diaNewTabViews = new WeakMap(); // browser -> { el, input, cleanup }
  const diaNewTabAnimated = new WeakSet(); // tabs that already played their opening transition
  let diaNewTabId = 0;

  function isDiaNewTabUri(spec) {
    return DIA_NEWTAB_URIS.has(spec || "");
  }

  function isDiaNewTabBrowser(browser) {
    if (!browser || !diaNewTabEnabled()) {
      return false;
    }
    const tab = gBrowser.getTabForBrowser?.(browser);
    if (!tab || tab.hasAttribute("zen-empty-tab") || tab.hasAttribute("zen-glance-tab")) {
      return false;
    }
    if (diaNewTabViews.has(browser)) {
      return true;
    }
    try {
      return isDiaNewTabUri(browser.currentURI?.spec);
    } catch (err) {
      return false;
    }
  }

  function focusDiaNewTabInput(tab) {
    const view = tab?.linkedBrowser && diaNewTabViews.get(tab.linkedBrowser);
    if (!view || !view.el.isConnected) {
      return false;
    }
    if (document.activeElement !== view.input) {
      view.input.focus();
    }
    return true;
  }

  function makeDiaSvg(viewBox, paths) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("aria-hidden", "true");
    for (const attrs of paths) {
      const tag = attrs._tag || "path";
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (k !== "_tag") {
          node.setAttribute(k, v);
        }
      }
      svg.append(node);
    }
    return svg;
  }

  function buildDiaEmblem() {
    const uid = ++diaNewTabId;
    const clipId = `zia-nt-clip-${uid}`;
    const gradId = `zia-nt-grad-${uid}`;
    const glowId = `zia-nt-glow-${uid}`;
    const cloudId = `zia-nt-cloud-${uid}`;

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("aria-hidden", "true");

    const el = (tag, attrs, parent) => {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        node.setAttribute(k, v);
      }
      parent?.append(node);
      return node;
    };

    const defs = el("defs", {}, svg);
    // Dia's horizon orb: a clean circular arc (260deg clockwise from bottom-left
    // to bottom-right) with rounded bottom tips and a gentle concave arch
    const clip = el("clipPath", { id: clipId }, defs);
    el(
      "path",
      {
        d: "M 14.76 79.57 A 46 46 0 1 1 85.24 79.57 C 82.6 82.7 79.8 83.0 77.0 81.8 C 68.5 78.2 59.5 75.0 50.0 75.0 C 40.5 75.0 31.5 78.2 23.0 81.8 C 20.2 83.0 17.4 82.7 14.76 79.57 Z",
      },
      clip
    );

    const grad = el("radialGradient", { id: gradId, cx: "38%", cy: "26%", r: "78%" }, defs);
    el("stop", { offset: "0%", style: "stop-color: var(--zia-nt-emblem-light)" }, grad);
    el("stop", { offset: "58%", style: "stop-color: var(--zia-nt-emblem-mid)" }, grad);
    el("stop", { offset: "100%", style: "stop-color: var(--zia-nt-emblem-deep)" }, grad);

    const glow = el("radialGradient", { id: glowId, cx: "66%", cy: "68%", r: "60%" }, defs);
    el("stop", { offset: "0%", style: "stop-color: var(--zia-nt-emblem-light); stop-opacity: 0.72" }, glow);
    el("stop", { offset: "65%", style: "stop-color: var(--zia-nt-emblem-mid); stop-opacity: 0.16" }, glow);
    el("stop", { offset: "100%", style: "stop-color: var(--zia-nt-emblem-deep); stop-opacity: 0" }, glow);

    // Subtle organic cloud texture inside the orb
    const filter = el("filter", { id: cloudId, x: "-10%", y: "-10%", width: "120%", height: "120%" }, defs);
    el("feTurbulence", { type: "fractalNoise", baseFrequency: "0.042 0.058", numOctaves: "3", seed: String((uid % 7) + 3), result: "noise" }, filter);
    el(
      "feColorMatrix",
      {
        in: "noise",
        type: "matrix",
        values: "0 0 0 0 1  0 0 0 0 0.85  0 0 0 0 0.45  0 0 0 0.28 0",
        result: "tint",
      },
      filter
    );
    el("feBlend", { in: "SourceGraphic", in2: "tint", mode: "soft-light" }, filter);

    const group = el("g", { "clip-path": `url(#${clipId})` }, svg);
    el("rect", { x: "0", y: "0", width: "100", height: "100", fill: `url(#${gradId})`, filter: `url(#${cloudId})` }, group);
    el("ellipse", { cx: "64", cy: "62", rx: "42", ry: "32", fill: `url(#${glowId})` }, group);
    el("ellipse", { cx: "32", cy: "28", rx: "28", ry: "20", fill: "rgba(255, 255, 255, 0.16)" }, group);
    return svg;
  }

  function buildDiaNewTabView(browser, tab, animate) {
    const make = (tag, className, parent, text) => {
      const node = document.createElementNS(XHTML_NS, tag);
      if (className) {
        node.className = className;
      }
      if (text != null) {
        node.textContent = text;
      }
      parent?.append(node);
      return node;
    };

    const el = make("div", "zia-newtab");
    if (animate) {
      el.setAttribute("zia-nt-enter", "");
    }

    make("div", "zia-nt-backdrop", el);
    make("div", "zia-nt-bloom", el);
    make("div", "zia-nt-horizon", el);

    const stage = make("div", "zia-nt-stage", el);
    const emblem = make("div", "zia-nt-emblem", stage);
    emblem.append(buildDiaEmblem());

    const card = make("div", "zia-nt-card", stage);
    const inputRow = make("div", "zia-nt-input-row", card);
    const searchIcon = make("span", "zia-nt-search-icon", inputRow);
    searchIcon.append(
      makeDiaSvg("0 0 24 24", [
        { _tag: "circle", cx: "11", cy: "11", r: "6.5" },
        { d: "M16 16l4.5 4.5" },
      ])
    );

    const input = make("input", "zia-nt-input", inputRow);
    input.type = "text";
    input.placeholder = "Search Google...";
    input.setAttribute("autocomplete", "off");
    input.setAttribute("aria-label", "Search Google");
    input.spellcheck = false;

    const clearBtn = make("button", "zia-nt-clear", inputRow);
    clearBtn.type = "button";
    clearBtn.setAttribute("aria-label", "Clear search");
    clearBtn.append(makeDiaSvg("0 0 24 24", [{ d: "M6 6l12 12M18 6L6 18" }]));

    const resultsWrap = make("div", "zia-nt-results-wrap", card);
    const resultsEl = make("div", "zia-nt-results", resultsWrap);
    resultsEl.setAttribute("role", "listbox");

    const foot = make("div", "zia-nt-foot", card);
    const engineTag = make("span", "zia-nt-engine-tag", foot);
    engineTag.append(
      makeDiaSvg("0 0 24 24", [
        {
          d: "M21.35 11.1H12v2.98h5.35c-.24 1.38-1.45 4.02-5.35 4.02-3.22 0-5.85-2.67-5.85-5.95s2.63-5.95 5.85-5.95c1.83 0 3.06.78 3.76 1.46l2.56-2.48C16.68 3.63 14.55 2.7 12 2.7 6.86 2.7 2.7 6.86 2.7 12s4.16 9.3 9.3 9.3c5.37 0 8.93-3.77 8.93-9.08 0-.61-.07-1.08-.18-1.52z",
        },
      ])
    );
    make("span", null, engineTag, "Google");

    const submitBtn = make("button", "zia-nt-submit", foot);
    submitBtn.type = "button";
    submitBtn.setAttribute("aria-label", "Search Google");

    const submitArrow = make("span", "zia-nt-submit-arrow", submitBtn);
    submitArrow.append(makeDiaSvg("0 0 24 24", [{ d: "M12 19V5M6 11l6-6 6 6" }]));

    const submitGoogle = make("span", "zia-nt-submit-google", submitBtn);
    make("span", null, submitGoogle, "Google");
    submitGoogle.append(makeDiaSvg("0 0 24 24", [{ d: "M18 6v6a3 3 0 0 1-3 3H6M10 11l-4 4 4 4" }]));

    // ---------- Google autocomplete & selection state ----------
    let items = [];
    let selectedIndex = 0;
    let suggestTimer = 0;
    let suggestController = null;
    let animTimer = 0;

    if (animate) {
      animTimer = setTimeout(() => {
        el.removeAttribute("zia-nt-enter");
      }, DIA_NEWTAB_ANIM_MS);
    }

    const runGoogleSearch = (rawQuery, inNewTab = false) => {
      const query = String(rawQuery || "").trim();
      if (!query) {
        return;
      }
      const url = GOOGLE_SEARCH_URL(query);
      try {
        if (inNewTab) {
          gBrowser.addTrustedTab(url);
          return;
        }
        browser.loadURI(Services.io.newURI(url), {
          triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
        });
      } catch (err) {
        noteError("dia newtab: search", err);
      }
    };

    const syncSelected = () => {
      const rows = resultsEl.children;
      for (let i = 0; i < rows.length; i++) {
        rows[i].toggleAttribute("selected", i === selectedIndex);
      }
    };

    const renderSuggestions = (query, suggestions) => {
      items = [query, ...suggestions];
      selectedIndex = 0;
      resultsEl.replaceChildren();
      for (let i = 0; i < items.length; i++) {
        const term = items[i];
        const row = make("button", "zia-nt-row", resultsEl);
        row.type = "button";
        row.setAttribute("role", "option");
        row.toggleAttribute("selected", i === 0);

        const ico = make("span", "zia-nt-row-icon", row);
        ico.append(
          makeDiaSvg("0 0 24 24", [
            { _tag: "circle", cx: "11", cy: "11", r: "6.5" },
            { d: "M16 16l4.5 4.5" },
          ])
        );
        const label = make("span", "zia-nt-row-label", row);
        make("span", null, label, term);
        if (i === 0) {
          make("span", "zia-nt-row-engine", label, " \u2014 Google");
        }

        row.addEventListener("mouseenter", () => {
          selectedIndex = i;
          syncSelected();
        });
        row.addEventListener("mousedown", (event) => {
          // keep input focused on mousedown so blur doesn't flicker
          event.preventDefault();
        });
        row.addEventListener("click", (event) => {
          runGoogleSearch(term, event.ctrlKey || event.metaKey);
        });
        row.addEventListener("auxclick", (event) => {
          if (event.button === 1) {
            event.preventDefault();
            runGoogleSearch(term, true);
          }
        });
      }
    };

    const abortSuggestions = () => {
      clearTimeout(suggestTimer);
      suggestTimer = 0;
      if (suggestController) {
        try {
          suggestController.abort();
        } catch (err) {}
        suggestController = null;
      }
    };

    const fetchSuggestions = (query) => {
      abortSuggestions();
      suggestTimer = setTimeout(async () => {
        const controller = new AbortController();
        suggestController = controller;
        try {
          const response = await fetch(GOOGLE_SUGGEST_URL(query), {
            signal: controller.signal,
            credentials: "omit",
          });
          if (!response.ok || controller.signal.aborted) {
            return;
          }
          const data = await response.json();
          if (controller.signal.aborted || input.value.trim() !== query) {
            return;
          }
          const list = Array.isArray(data?.[1]) ? data[1] : [];
          const lower = query.toLowerCase();
          const filtered = [];
          const seen = new Set([lower]);
          for (const entry of list) {
            const text = String(entry || "").trim();
            const key = text.toLowerCase();
            if (text && !seen.has(key)) {
              seen.add(key);
              filtered.push(text);
              if (filtered.length >= DIA_NEWTAB_MAX_SUGGESTIONS) {
                break;
              }
            }
          }
          renderSuggestions(query, filtered);
        } catch (err) {
          if (err?.name !== "AbortError") {
            noteError("dia newtab: suggest", err);
          }
        }
      }, 60);
    };

    const resetQuery = () => {
      abortSuggestions();
      input.value = "";
      items = [];
      selectedIndex = 0;
      card.removeAttribute("has-query");
      resultsEl.replaceChildren();
    };

    input.addEventListener("input", () => {
      const query = input.value.trim();
      if (!query) {
        resetQuery();
        return;
      }
      card.setAttribute("has-query", "");
      if (!items.length) {
        renderSuggestions(query, []);
      } else {
        // Keep current suggestions visible until new ones arrive to avoid row-count flicker
        items[0] = query;
        selectedIndex = 0;
        syncSelected();
        const firstTerm = resultsEl.firstElementChild?.querySelector(".zia-nt-row-label > span:first-child");
        if (firstTerm) {
          firstTerm.textContent = query;
        }
      }
      fetchSuggestions(query);
    });

    input.addEventListener("keydown", (event) => {
      // Let browser shortcuts (Ctrl/Cmd+T, L, W, Tab, etc.) pass straight through
      if (event.altKey) {
        return;
      }
      if (event.ctrlKey || event.metaKey) {
        if (event.key === "Enter" && input.value.trim()) {
          event.preventDefault();
          event.stopPropagation();
          runGoogleSearch(items[selectedIndex] || input.value, true);
        }
        return;
      }
      if (event.key === "ArrowDown" && items.length) {
        event.preventDefault();
        event.stopPropagation();
        selectedIndex = (selectedIndex + 1) % items.length;
        syncSelected();
      } else if (event.key === "ArrowUp" && items.length) {
        event.preventDefault();
        event.stopPropagation();
        selectedIndex = (selectedIndex - 1 + items.length) % items.length;
        syncSelected();
      } else if (event.key === "Tab" && items.length > 1) {
        event.preventDefault();
        event.stopPropagation();
        selectedIndex = event.shiftKey
          ? (selectedIndex - 1 + items.length) % items.length
          : (selectedIndex + 1) % items.length;
        syncSelected();
      } else if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        runGoogleSearch(items[selectedIndex] || input.value, false);
      } else if (event.key === "Escape") {
        if (input.value) {
          event.preventDefault();
          event.stopPropagation();
          resetQuery();
        }
      }
    });

    clearBtn.addEventListener("click", () => {
      resetQuery();
      input.focus();
    });

    submitBtn.addEventListener("click", (event) => {
      if (!input.value.trim()) {
        input.focus();
        return;
      }
      runGoogleSearch(items[selectedIndex] || input.value, event.ctrlKey || event.metaKey);
    });

    // Clicking empty backdrop returns focus cleanly to the Google search box
    el.addEventListener("mousedown", (event) => {
      if (!card.contains(event.target)) {
        event.preventDefault();
        input.focus();
      }
    });

    return {
      el,
      input,
      playEnter() {
        clearTimeout(animTimer);
        el.setAttribute("zia-nt-enter", "");
        animTimer = setTimeout(() => {
          el.removeAttribute("zia-nt-enter");
        }, DIA_NEWTAB_ANIM_MS);
      },
      cleanup() {
        abortSuggestions();
        clearTimeout(animTimer);
        el.remove();
      },
    };
  }

  function watchDiaNewTab() {
    const syncRootFlag = () => {
      const selected = gBrowser.selectedBrowser;
      const onNewTab = !!selected && diaNewTabViews.has(selected);
      setFlag("zia-on-newtab", onNewTab);
      if (onNewTab) {
        applyDiaNewTabToolbarInk();
      }
    };

    const unmount = (browser) => {
      const view = diaNewTabViews.get(browser);
      if (!view) {
        return;
      }
      diaNewTabViews.delete(browser);
      view.el.closest(".browserStack")?.removeAttribute("zia-newtab-active");
      view.cleanup();
      if (browser === gBrowser.selectedBrowser) {
        syncRootFlag();
        // Restore site colour for the page now showing in this tab
        appliedColorKey = null;
        updateColor();
      }
    };

    const mount = (browser, tab, animate = false) => {
      if (!browser || !tab || !diaNewTabEnabled() || tab.hasAttribute("zen-empty-tab") || tab.hasAttribute("zen-glance-tab")) {
        return;
      }
      const stack = browser.closest?.(".browserStack");
      if (!stack) {
        return;
      }
      if (diaNewTabViews.has(browser)) {
        const existing = diaNewTabViews.get(browser);
        stack.setAttribute("zia-newtab-active", "");
        if (browser === gBrowser.selectedBrowser) {
          if (animate && !diaNewTabAnimated.has(tab)) {
            diaNewTabAnimated.add(tab);
            existing.playEnter();
          }
          syncRootFlag();
        }
        return;
      }
      const selected = browser === gBrowser.selectedBrowser;
      const shouldAnimate = animate && selected && !diaNewTabAnimated.has(tab);
      if (shouldAnimate) {
        diaNewTabAnimated.add(tab);
      }
      const view = buildDiaNewTabView(browser, tab, shouldAnimate);
      diaNewTabViews.set(browser, view);
      stack.setAttribute("zia-newtab-active", "");
      stack.append(view.el);
      if (selected) {
        syncRootFlag();
        if (!focusAddressBarOnNewTab()) {
          requestAnimationFrame(() => {
            if (gBrowser.selectedTab === tab && !gURLBar?.focused) {
              view.input.focus();
            }
          });
        }
      }
    };

    const syncBrowser = (browser, spec, animate = false) => {
      if (!browser) {
        return;
      }
      const tab = gBrowser.getTabForBrowser?.(browser);
      if (!tab || !diaNewTabEnabled() || tab.hasAttribute("zen-empty-tab") || tab.hasAttribute("zen-glance-tab")) {
        unmount(browser);
        return;
      }
      const uri = spec ?? browser.currentURI?.spec ?? "";
      if (isDiaNewTabUri(uri)) {
        mount(browser, tab, animate);
      } else {
        unmount(browser);
      }
    };

    const syncAll = () => {
      for (const tab of gBrowser.tabs) {
        const isSelected = tab === gBrowser.selectedTab;
        if (!isSelected) {
          diaNewTabAnimated.add(tab);
        }
        syncBrowser(tab.linkedBrowser, undefined, isSelected);
      }
      syncRootFlag();
    };

    const { STATE_START, STATE_IS_WINDOW } = Ci.nsIWebProgressListener;
    gBrowser.addTabsProgressListener({
      onStateChange(browser, webProgress, request, stateFlags) {
        if (!webProgress.isTopLevel || !(stateFlags & STATE_IS_WINDOW) || !(stateFlags & STATE_START)) {
          return;
        }
        let spec = "";
        try {
          spec = request?.QueryInterface(Ci.nsIChannel).originalURI?.spec || "";
        } catch (err) {
          return;
        }
        if (isDiaNewTabUri(spec)) {
          syncBrowser(browser, spec, true);
        }
      },
      onLocationChange(browser, webProgress, _request, location) {
        if (!webProgress.isTopLevel) {
          return;
        }
        syncBrowser(browser, location?.spec || "", true);
      },
    });

    gBrowser.tabContainer.addEventListener("TabOpen", (event) => {
      const tab = event.target;
      const browser = tab?.linkedBrowser;
      if (!browser) {
        return;
      }
      syncBrowser(browser, browser.currentURI?.spec, true);
      requestAnimationFrame(() => syncBrowser(browser, browser.currentURI?.spec, true));
    });

    gBrowser.tabContainer.addEventListener("TabSelect", () => {
      const tab = gBrowser.selectedTab;
      if (tab?.linkedBrowser) {
        syncBrowser(tab.linkedBrowser, tab.linkedBrowser.currentURI?.spec, true);
      }
      syncRootFlag();
    });

    gBrowser.tabContainer.addEventListener("TabClose", (event) => {
      const browser = event.target?.linkedBrowser;
      if (browser) {
        unmount(browser);
      }
    });

    // Keep toolbar ink synced if the user switches between light & dark spaces on a new tab
    new MutationObserver(() => {
      if (root.hasAttribute("zia-on-newtab")) {
        applyDiaNewTabToolbarInk();
      }
    }).observe(root, { attributes: true, attributeFilter: ["zia-light"] });

    watchPrefs(["zia.newtab.real-tab", "zia.newtab.dia-style", EXTENSION_NEW_TAB_PREF], syncAll);
    syncAll();
  }
