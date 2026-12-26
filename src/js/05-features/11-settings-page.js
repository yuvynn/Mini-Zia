  // ---------- Zia Settings: Zia's settings in a tabbed multi-page panel over a dimmed
  // window (05-settings-page.css), from the ⋯ menu. Built dynamically from preferences.json,
  // organized into focused category pages with grouped inset cards, segmented controls,
  // action buttons, live search across all sections, and per-setting / per-section reset.
  let settingsList = null;
  const loadSettingsList = async () =>
    (settingsList ??= await (await fetch(modUri("preferences.json"))).json());

  // every setting the panel shows or decides a row by (its conditions), by name
  function settingValues(list) {
    const kinds = new Map();
    for (const entry of list) {
      if (entry.property && entry.type !== "separator") {
        kinds.set(entry.property, entry.type === "checkbox" ? "boolean" : "string");
      }
      const walk = (conditions) => {
        for (const cond of [conditions || []].flat()) {
          const test = cond.if || cond.not;
          if (test?.property && !kinds.has(test.property)) {
            kinds.set(test.property, typeof test.value);
          }
          walk(cond.conditions);
        }
      };
      walk(entry.conditions);
    }
    const values = {};
    for (const [property, kind] of kinds) {
      const entry = list.find((one) => one.property === property);
      try {
        values[property] =
          kind === "boolean"
            ? getBool(property, entry?.defaultValue ?? false)
            : kind === "number"
              ? getInt(property, 0)
              : getStr(property, entry?.defaultValue ?? "");
      } catch (err) {
        values[property] = entry?.defaultValue ?? null;
      }
    }
    return values;
  }

  function writeSetting(list, property, value) {
    const entry = list.find((one) => one.property === property && one.type !== "separator");
    if (!entry) {
      return;
    }
    if (entry.type === "checkbox" && typeof value === "boolean") {
      Services.prefs.setBoolPref(property, value);
    } else if (
      entry.type === "dropdown" &&
      typeof value === "string" &&
      (entry.options?.some((option) => option.value === value) ||
        // (an AI service's model: its list is fetched live, beyond the few in preferences.json)
        (window.ziaTidyModels?.handles(property) && /^[\w.:/@+-]{1,200}$/.test(value)))
    ) {
      Services.prefs.setStringPref(property, value);
    } else if (entry.type === "string" && typeof value === "string" && value.length <= 4096) {
      Services.prefs.setStringPref(property, value);
    }
  }

  // Short names for the panel, each with its detail under it (Sine's list keeps the
  // full labels). A setting not named here splits its own label: what's in brackets goes
  // into the detail line.
  const SETTING_NAMES = {
    "zia.toolbar.site-color": ["Site-coloured toolbar", "Off: the theme's colour."],
    "zia.loading-bar.accent-color": ["Accent-coloured loading bar", "Uses Zen's accent colour. Off: Zia blue."],
    "zia.tabs.no-glow": ["Hide selected-tab glow", ""],
    "zia.tabs.favicon-glow": ["Site-tinted glow", "The selected tab's glow and sound bars take the site's colours."],
    "zia.tabs.dim-asleep": ["Dim asleep tabs", "Also essentials and folders."],
    "zia.tabs.no-pin-slash": ["Hide pinned-tab slash", "In a pinned tab that's moved off its page. Its icon still takes it back."],
    "zia.glass": ["Glass edges", "Essentials, cards and Library buttons edged like macOS Tahoe's glass, lighting up where pressed. Off: Zia's fine shine."],
    "zia.glass.blur-over-video": ["Blur over video", "See-through surfaces keep blurring a video behind them. The video comes out duller, and HDR video loses its HDR."],
    "zia.page.rounding": ["Zia page corners", "Off: Zen's."],
    "zia.squircle": ["Squircle corners", "On essentials, cards, pop-ups and buttons. Off: regular rounded corners."],
    "zia.page.edge-to-edge": ["Edge-to-edge page", "No gap or rounded corners around the page."],
    "zia.ultra": ["Ultra effects", "A loading orb, the open essential's colour drifting, the music player glowing in its artwork's colours, a springy Library and a metal welcome logo."],
    "zia.features.tab-hover-cards": ["Hover cards", "For tabs and folders."],
    "zia.cards.blur": ["See-through hover cards", "What's behind is blurred. Solid while a video shows, which keeps its colours."],
    "zia.cards.page-picture": ["Page pictures", "A picture of the tab's page at the top of its hover card."],
    "zia.folders.tint-card": ["Folder-coloured cards", "A coloured folder's hover card takes its colour."],
    "zia.tabs.sound-bars": ["Sound bars", "On playing tabs. Off: Zen's speaker."],
    "zia.sound-bars.color": ["Sound bars' colour", "As the glow, the music's artwork, or plain."],
    "zia.sound-bars.always-move": ["Always animate sound bars", "Even when your system asks for less motion."],
    "zia.features.tab-numbers": ["Tab numbers", "Hold Cmd/Ctrl (or Option/Alt) to number your tabs, then type one to go to it."],
    "zia.tab-numbers.key": ["Key to hold", "Option/Alt leaves Cmd/Ctrl and a number to Zen."],
    "zia.tab-numbers.always": ["Always show tab numbers", ""],
    "zia.tab-numbers.color": ["Typed number colour", ""],
    "zia.features.undo-close": ["Cmd/Ctrl+Z reopens tabs", "Brings back the last closed tab."],
    "zia.glance.thumbnail": ["Glance thumbnails", "A glance shows on its tab as a small picture of the page."],
    "zia.glance.links": ["Links open in Glance", "Shift+click opens a tab instead. Other sites: links within a site open as usual."],
    "zia.glance.genie": ["Genie opening", "Glance pages grow out of the link, as a genie."],
    "zia.essentials.zia-width": ["Narrower essentials", "Off: Zen's widths."],
    "zia.essentials.two-per-row": ["Two essentials per row", "For a narrower sidebar."],
    "zia.essentials.fill-row": ["Stretch the last essential", "It fills the rest of its row."],
    "zia.essentials.split": ["Split essentials", "Drag a two-site split onto the essentials. Experimental."],
    "zia.sidebar.text-size": ["Sidebar text size", ""],
    "zia.sidebar.space-label": ["Space name and icon", "Where the open space's name and icon show. Hidden, or the icon only, the spaces at the foot of the sidebar keep their icons."],
    "zia.spaces.collapse-icons": ["Space switcher as dots", "The spaces at the foot of the sidebar show as dots, with the open space's icon. Each icon shows as you point at it."],
    "zia.folders.zia-look": ["Zia folders", "Off: Zen's own."],
    "zia.folders.bounce": ["Springy folders", "Folders open and close with a spring."],
    "zia.folders.tint-when-open": ["Folder colour on hover only", "Coloured folders show their colour when hovered or open."],
    "zia.features.folder-icon-suggest": ["Smart folder names", "Names new folders with a local model. A one-time ~25 MB download."],
    "zia.sidebar-panels.style": ["Zia-style panels", "Bookmarks, History and Synced Tabs."],
    "zia.sidebar-panels.beside": ["Panels beside the page", "Full height, as a second sidebar."],
    "zia.library.zen-look": ["Zen's Library look", "Off: Zia's."],
    "zia.compact.sidebar-blur": ["See-through compact sidebar", "The page is blurred behind it. Solid while a video shows, which keeps its colours."],
    "zia.compact.hide-toolbar": ["Hide toolbar with sidebar out", "In compact mode, while the sidebar is showing."],
    "zia.compact.toolbar-over-page": ["Toolbar over the page", "The hidden toolbar fades in over the page. Off: it opens in the gap above, as Zen's does."],
    "zia.urlbar.zia-look": ["Zia address bar", "Off: Zen's own."],
    "zia.urlbar.dia-style": ["Zia address pop-up", "Off: Zen's."],
    "zia.urlbar.pop-up-blur": ["See-through pop-up", "The page is blurred behind it. Solid while a video shows, which keeps its colours."],
    "zia.urlbar.site-color": ["Site-coloured pop-up", "Takes the toolbar's colour as it opens."],
    "zia.urlbar.title-only": ["Title only", "Shows the page's title in the domain's colour until clicked."],
    "zia.urlbar.full-url": ["Full address", "Rather than the domain and title."],
    "zia.urlbar.center-text": ["Centred address", ""],
    "zia.urlbar.center-bar": ["Centred address bar", "As much room before it as after: the buttons either side balanced."],
    "zia.urlbar.center-text.pop-up-left": ["Pop-up text from the left", "When the address bar is opened."],
    "zia.urlbar.position": ["Address bar position", ""],
    "zia.features.find-bar": ["Zia find bar", "For finding in the page."],
    "zia.newtab.real-tab": ["Real new tabs", "Cmd/Ctrl+T and + New Tab open a tab. Off: Zen's floating address bar."],
    "zia.newtab.dia-style": ["Dia new tab page", "Translucent theme-matched new tab with Google search. Off: search engine's page or Zen's."],
    "zia.newtab.search-engine": ["Search page in new tabs", "Your search engine's page, unless an extension has its own. Off: Zen's new tab page."],
    "zia.newtab.focus-address-bar": ["New tabs start in the address bar", "Ready to type."],
    "zia.swipe.dia-arrow": ["Swipe arrow", "Dia's round arrow when swiping back or forward. Hold it to list the pages."],
    "zia.split.pane-bars": ["Address bar on each pane", "In split view. Off: one address bar, for the pane you're in."],
    "zia.split.drop-cards": ["Split drop cards", "When dragging a tab onto the page to split it. Off: Zen's."],
    "zia.pdf.dia-style": ["Zia PDF viewer", "Reopen a PDF to see it."],
    "zia.status-bar": ["Link previews", "Shows where a link goes, at the foot of the page, as you hover it."],
    "zia.window-buttons.hide": ["Hide window buttons", "For keyboard users."],
    "zia.window-buttons.dim": ["Dimmed window buttons", "They just dim on hover. Off: Windows' own."],
    "zia.toolbar.menu-button": ["⋯ menu", "At the end of the toolbar."],
    "zia.features.media-player": ["Music player card", ""],
    "zia.media.keep-with-pip": ["Keep player with picture-in-picture", "The music player stays when its video pops out."],
    "zia.media.youtube-channel-art": ["YouTube channel art", "The player shows the channel's picture, not the video's."],
    "zia.media.hide-emoji": ["No emoji in the player", "Titles and artist names leave out their emoji."],
    "zia.pip.dia-style": ["Zia picture-in-picture controls", "Off: Firefox's."],
    "zia.pip.tuck": ["Tuck picture-in-picture", "Push it against a screen edge, or right-click it."],
    "zia.pip.tuck-spot": ["Tuck into", ""],
    "zia.pip.tuck-peek": ["Full peek", "Pointing at tucked picture-in-picture shows all of it until the pointer leaves. Off: it nudges out."],
    "zia.pip.auto-on-tab-switch": ["Auto picture-in-picture", "A playing video pops out as you leave its tab. Firefox's own."],
    "zia.features.tidy-downloads": ["Rename downloads with AI", "Finished downloads get clear names, with an undo. Restart after turning on."],
    "extensions.downloads.ai_provider": ["AI service", ""],
    "extensions.downloads.mistral_api_key": ["Mistral API key", ""],
    "extensions.downloads.mistral_model": ["Mistral model", ""],
    "extensions.downloads.openai_api_key": ["OpenAI API key", ""],
    "extensions.downloads.openai_model": ["OpenAI model", ""],
    "extensions.downloads.anthropic_api_key": ["Anthropic API key", ""],
    "extensions.downloads.anthropic_model": ["Anthropic model", ""],
    "extensions.downloads.google_api_key": ["Google AI API key", ""],
    "extensions.downloads.google_model": ["Gemini model", ""],
    "extensions.downloads.ollama_base_url": ["Ollama address", ""],
    "extensions.downloads.ollama_model": ["Ollama model", ""],
    "extensions.downloads.openrouter_api_key": ["OpenRouter API key", ""],
    "extensions.downloads.openrouter_model": ["OpenRouter model", ""],
    "extensions.downloads.openai_compat_api_key": ["Endpoint API key", ""],
    "extensions.downloads.openai_compat_base_url": ["Endpoint address", ""],
    "extensions.downloads.openai_compat_model": ["Endpoint model", ""],
    "extensions.downloads.enable_debug": ["Renaming log", ""],
    "zia.welcome.show": ["Tour after updates", "Shows the welcome tour when an update brings something new."],
    "zia.welcome.again": ["Welcome tour", "Walk through Mini Zia's features and setup again."],
    "zia.welcome.whats-new-again": ["What's new", "Preview the highlights introduced in this release."],
  };

  // Category metadata: short nav label, subtitle shown in the page header, and 24x24 stroke icon
  const SECTION_META = {
    Look: {
      nav: "Look",
      desc: "Corners, site-coloured toolbar, glass finishes and motion.",
      icon: "M12 3a9 9 0 1 0 9 9c0-.5-.4-.9-.9-.9h-2.1a2 2 0 0 1-1.9-2.6A6 6 0 0 0 12 3zM7.5 10.5h.01M10.5 7.5h.01M14.5 7.5h.01",
    },
    "Tabs and essentials": {
      nav: "Tabs & Essentials",
      desc: "Hover cards, audio indicators, shortcuts, Glance and essential tiles.",
      icon: "M4 7a2 2 0 0 1 2-2h5l2 2h5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7z",
    },
    "Sidebar and folders": {
      nav: "Sidebar",
      desc: "Typography, space switcher, folders, panels and compact mode.",
      icon: "M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5zM9 3v18",
    },
    "Address bar and new tabs": {
      nav: "Address & New Tab",
      desc: "URL bar placement, command pop-up, find bar and Dia new tab page.",
      icon: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7zM7 16h10M7 19h6",
    },
    Page: {
      nav: "Page & Split",
      desc: "Swipe gestures, split panes, PDF viewer and window buttons.",
      icon: "M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5zM12 3v18",
    },
    Media: {
      nav: "Media & PiP",
      desc: "Sidebar music player card and picture-in-picture controls.",
      icon: "M9 18V6l11-2v12M9 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 0 1 5 0zM20 16a2.5 2.5 0 1 1-5 0a2.5 2.5 0 0 1 5 0z",
    },
    "Rename downloads with AI": {
      nav: "AI Downloads",
      desc: "Automatically rename finished downloads using local or cloud AI.",
      icon: "M12 3v11m0 0l-4-4m4 4l4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2",
    },
    "Welcome tour": {
      nav: "Welcome",
      desc: "Onboarding tour and release highlights.",
      icon: "M12 3l2.2 5.3L20 10.5l-5.3 2.2L12 18l-2.2-5.3L4 10.5l5.8-2.2L12 3z",
    },
  };

  // Logical sub-groups so each page reads as clean inset cards rather than a long switch wall
  const SETTING_GROUPS = {
    // Look
    "zia.squircle": "Corners & Page",
    "zia.page.rounding": "Corners & Page",
    "zia.page.edge-to-edge": "Corners & Page",
    "zia.toolbar.site-color": "Toolbar & Tabs",
    "zia.loading-bar.accent-color": "Toolbar & Tabs",
    "zia.tabs.no-glow": "Toolbar & Tabs",
    "zia.tabs.favicon-glow": "Toolbar & Tabs",
    "zia.tabs.dim-asleep": "Toolbar & Tabs",
    "zia.tabs.no-pin-slash": "Toolbar & Tabs",
    "zia.glass": "Glass & Effects",
    "zia.glass.blur-over-video": "Glass & Effects",
    "zia.ultra": "Glass & Effects",
    // Tabs and essentials
    "zia.features.tab-hover-cards": "Hover Cards",
    "zia.cards.blur": "Hover Cards",
    "zia.cards.page-picture": "Hover Cards",
    "zia.folders.tint-card": "Hover Cards",
    "zia.tabs.sound-bars": "Audio & Shortcuts",
    "zia.sound-bars.always-move": "Audio & Shortcuts",
    "zia.sound-bars.color": "Audio & Shortcuts",
    "zia.features.tab-numbers": "Audio & Shortcuts",
    "zia.tab-numbers.key": "Audio & Shortcuts",
    "zia.tab-numbers.always": "Audio & Shortcuts",
    "zia.tab-numbers.color": "Audio & Shortcuts",
    "zia.features.undo-close": "Audio & Shortcuts",
    "zia.glance.thumbnail": "Glance",
    "zia.glance.links": "Glance",
    "zia.glance.genie": "Glance",
    "zia.essentials.zia-width": "Essentials",
    "zia.essentials.two-per-row": "Essentials",
    "zia.essentials.fill-row": "Essentials",
    "zia.essentials.split": "Essentials",
    // Sidebar and folders
    "zia.sidebar.text-size": "Typography & Spaces",
    "zia.sidebar.space-label": "Typography & Spaces",
    "zia.spaces.collapse-icons": "Typography & Spaces",
    "zia.folders.zia-look": "Folders",
    "zia.folders.bounce": "Folders",
    "zia.folders.tint-when-open": "Folders",
    "zia.features.folder-icon-suggest": "Folders",
    "zia.sidebar-panels.style": "Panels & Library",
    "zia.sidebar-panels.beside": "Panels & Library",
    "zia.library.zen-look": "Panels & Library",
    "zia.compact.sidebar-blur": "Compact Mode",
    "zia.compact.hide-toolbar": "Compact Mode",
    "zia.compact.toolbar-over-page": "Compact Mode",
    // Address bar and new tabs
    "zia.urlbar.position": "Address Bar",
    "zia.urlbar.center-bar": "Address Bar",
    "zia.urlbar.zia-look": "Address Bar",
    "zia.urlbar.dia-style": "Address Bar",
    "zia.urlbar.pop-up-blur": "Address Bar",
    "zia.urlbar.site-color": "Address Bar",
    "zia.urlbar.title-only": "Address Bar",
    "zia.urlbar.full-url": "Address Bar",
    "zia.urlbar.center-text": "Address Bar",
    "zia.urlbar.center-text.pop-up-left": "Address Bar",
    "zia.features.find-bar": "Address Bar",
    "zia.newtab.real-tab": "New Tab Page",
    "zia.newtab.dia-style": "New Tab Page",
    "zia.newtab.search-engine": "New Tab Page",
    "zia.newtab.focus-address-bar": "New Tab Page",
    // Page
    "zia.swipe.dia-arrow": "Navigation & Split View",
    "zia.split.pane-bars": "Navigation & Split View",
    "zia.split.drop-cards": "Navigation & Split View",
    "zia.pdf.dia-style": "Content & Window",
    "zia.status-bar": "Content & Window",
    "zia.window-buttons.hide": "Content & Window",
    "zia.window-buttons.dim": "Content & Window",
    "zia.toolbar.menu-button": "Content & Window",
    // Media
    "zia.features.media-player": "Music Player",
    "zia.media.keep-with-pip": "Music Player",
    "zia.media.youtube-channel-art": "Music Player",
    "zia.media.hide-emoji": "Music Player",
    "zia.pip.dia-style": "Picture-in-Picture",
    "zia.pip.tuck": "Picture-in-Picture",
    "zia.pip.tuck-spot": "Picture-in-Picture",
    "zia.pip.tuck-peek": "Picture-in-Picture",
    "zia.pip.auto-on-tab-switch": "Picture-in-Picture",
    // AI Downloads
    "zia.features.tidy-downloads": "AI Renaming",
    "extensions.downloads.ai_provider": "AI Renaming",
    "extensions.downloads.enable_debug": "Diagnostics",
    // Welcome tour
    "zia.welcome.show": "Onboarding & Updates",
    "zia.welcome.again": "Onboarding & Updates",
    "zia.welcome.whats-new-again": "Onboarding & Updates",
  };

  // Compact segmented pill labels for short multi-choice dropdowns (replaces native selects)
  const SEGMENTED_CONTROLS = {
    "zia.urlbar.position": { top: "Top", bottom: "Bottom" },
    "zia.sidebar.text-size": { smaller: "Smaller", small: "Small", default: "Default", large: "Large" },
    "zia.glance.links": { off: "Off", external: "Other sites", all: "Every link" },
    "zia.tab-numbers.key": { cmd: "Cmd / Ctrl", alt: "Option / Alt" },
    "zia.tab-numbers.color": { blue: "Zia blue", space: "Space" },
    "zia.sound-bars.color": { glow: "Tab glow", artwork: "Artwork", plain: "Plain" },
  };

  // One-shot trigger prefs rendered as clean action buttons instead of self-resetting switches
  const ACTION_BUTTONS = {
    "zia.welcome.again": "Open tour",
    "zia.welcome.whats-new-again": "View highlights",
  };

  function settingName(entry) {
    const [name, detail] = SETTING_NAMES[entry.property] || [];
    if (name) {
      return [name, detail || entry.description || ""];
    }
    const bracket = entry.label.match(/^(.*?)\s*\((.*)\)\s*$/);
    const rest = bracket ? bracket[2].charAt(0).toUpperCase() + bracket[2].slice(1) : "";
    return [bracket ? bracket[1] : entry.label, [rest, entry.description].filter(Boolean).join(". ")];
  }

  // A setting added lately carries "since" in preferences.json, the release that brought it:
  // those from the newest three feature releases show "New" till they've been on screen here
  // once.
  const NEW_SEEN_PREF = "zia.settings.seen-new";
  function newSettings(list) {
    const minor = (version) => Number(version.split(".")[1]);
    const stamped = list.filter((entry) => entry.since && entry.type !== "separator");
    const newest = Math.max(0, ...stamped.map((entry) => minor(entry.since)));
    const seen = getStr(NEW_SEEN_PREF, "").split(",");
    const fresh = new Set();
    for (const entry of stamped) {
      if (newest - minor(entry.since) < 3 && !seen.includes(entry.property)) {
        fresh.add(entry.property);
      }
    }
    return { fresh, seen, stamped };
  }

  async function showZiaSettings() {
    const open = document.getElementById("zia-settings");
    if (open && !open.hasAttribute("closing")) {
      return;
    }
    open?.remove();
    const list = await loadSettingsList();
    const platform = { macosx: "macos", win: "windows" }[AppConstants.platform] || "linux";
    let values = settingValues(list);
    const news = newSettings(list);

    const make = (tag, className, parent, text) => {
      const el = document.createElementNS(XHTML_NS, tag);
      if (className) {
        el.className = className;
      }
      if (text != null) {
        el.textContent = text;
      }
      parent?.append(el);
      return el;
    };
    const setOptions = (select, options) => {
      select.replaceChildren();
      for (const option of options) {
        make("option", null, select, option.label).value = option.value;
      }
    };
    const icon = (parent, d) => {
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", d);
      svg.append(path);
      parent.append(svg);
      return svg;
    };

    // ---------- frame: Zen Settings style split window (frosted left rail with top
    // search + categories, right elevated content pane with top-right close)
    const overlay = make("div");
    overlay.id = "zia-settings";
    overlay.setAttribute("popover", "manual");
    const scrim = make("div", "zia-set-scrim", overlay);
    const card = make("div", "zia-set-card", scrim);
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Zia Tweaks");

    // Left rail: top search bar + grouped category list + quiet footer mark
    const rail = make("div", "zia-set-rail", card);
    const searchWrap = make("div", "zia-set-search-wrap", rail);
    const searchBox = make("label", "zia-set-search", searchWrap);
    icon(searchBox, "M10.5 4.5a6 6 0 1 0 0 12a6 6 0 0 0 0-12zM19.5 19.5l-4.5-4.5");
    const search = make("input", null, searchBox);
    search.type = "search";
    search.placeholder = "Search";
    search.setAttribute("autocomplete", "off");
    search.spellcheck = false;
    const clearSearch = make("button", "zia-set-search-clear", searchBox);
    clearSearch.type = "button";
    clearSearch.setAttribute("aria-label", "Clear search");
    clearSearch.hidden = true;
    icon(clearSearch, "M7 7l10 10M17 7L7 17");

    const nav = make("div", "zia-set-nav", rail);
    nav.setAttribute("role", "navigation");
    nav.setAttribute("aria-label", "Zia Tweaks categories");

    const railFoot = make("div", "zia-set-rail-foot", rail);
    make("span", "zia-set-brand-name", railFoot, "Zia Tweaks");
    make("span", "zia-set-version", railFoot, "v3.0");

    // Right column: borderless header (page title + reset + close) + scrollable content
    const main = make("div", "zia-set-main", card);
    const head = make("div", "zia-set-head", main);
    const headInfo = make("div", "zia-set-head-info", head);
    const headTitle = make("div", "zia-set-page-title", headInfo, "Look");
    headTitle.setAttribute("role", "heading");
    headTitle.setAttribute("aria-level", "2");
    const headMeta = make("div", "zia-set-page-desc", headInfo, "");
    const headActions = make("div", "zia-set-head-actions", head);

    const resetSectionBtn = make("button", "zia-set-reset-section", headActions, "Reset defaults");
    resetSectionBtn.type = "button";
    resetSectionBtn.title = "Restore defaults for this category";
    resetSectionBtn.hidden = true;

    const closeButton = make("button", "zia-set-close", headActions);
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close");
    icon(closeButton, "M6 6l12 12M18 6L6 18");

    const listEl = make("div", "zia-set-list", main);

    // Sine's condition evaluator
    const holds = (conditions, operator) => {
      const results = [conditions].flat().map((cond) => {
        if (cond.if || cond.not) {
          const test = cond.if || cond.not;
          return (values[test.property] === test.value) === !cond.not;
        }
        return cond.conditions ? holds(cond.conditions, cond.operator || "AND") : false;
      });
      return operator === "OR" ? results.some(Boolean) : results.every(Boolean);
    };

    const isDefaultValue = (entry, value) => {
      if (entry.defaultValue === undefined) {
        return true;
      }
      if (entry.type === "checkbox") {
        return Boolean(value) === Boolean(entry.defaultValue);
      }
      return (value ?? "") === (entry.defaultValue ?? "");
    };

    // ---------- build sections, sub-groups & controls
    const sections = [];
    const rows = [];
    const seenNow = new Set();
    let activeSection = null;
    let currentSection = null;

    const getOrCreateGroup = (sec, groupName) => {
      if (sec.groups.has(groupName)) {
        return sec.groups.get(groupName);
      }
      const wrap = make("div", "zia-set-subgroup", sec.el);
      if (groupName) {
        make("div", "zia-set-subgroup-title", wrap, groupName);
      }
      const box = make("div", "zia-set-group", wrap);
      const grp = { name: groupName, wrap, box, rows: [] };
      sec.groups.set(groupName, grp);
      return grp;
    };

    const NAV_DIVIDERS = new Set(["Page", "Rename downloads with AI"]);
    const newSection = (label) => {
      if (NAV_DIVIDERS.has(label) && sections.length) {
        make("div", "zia-set-nav-sep", nav);
      }
      const meta = SECTION_META[label] || {
        nav: label,
        desc: "",
        icon: "M12 5v14M5 12h14",
      };
      const el = make("div", "zia-set-section", listEl);
      // Shown only in cross-section search mode so results clearly identify their category
      make("div", "zia-set-search-section-label", el, label);

      const link = make("button", "zia-set-nav-item", nav);
      link.type = "button";
      const navIcon = make("span", "zia-set-nav-icon", link);
      icon(navIcon, meta.icon);
      make("span", "zia-set-nav-label", link, meta.nav);
      const badge = make("span", "zia-set-nav-badge", link);
      badge.hidden = true;

      const sec = { label, meta, el, link, badge, groups: new Map(), rows: [] };
      link.addEventListener("click", () => {
        if (search.value) {
          search.value = "";
          clearSearch.hidden = true;
        }
        selectSection(sec);
      });
      sections.push(sec);
      currentSection = sec;
      if (!activeSection) {
        activeSection = sec;
      }
    };

    const selectSection = (sec) => {
      activeSection = sec;
      for (const part of sections) {
        const isCur = part === sec;
        part.link.classList.toggle("cur", isCur);
        part.link.setAttribute("aria-current", isCur ? "page" : "false");
      }
      show();
      listEl.scrollTop = 0;
    };

    for (const entry of list) {
      if (entry.type === "separator") {
        newSection(entry.label);
        continue;
      }
      if (!currentSection) {
        newSection("General");
      }
      if (entry.disabledOn?.includes(platform)) {
        continue;
      }

      const defaultGroup =
        currentSection.label === "Rename downloads with AI" && entry.property !== "zia.features.tidy-downloads" && entry.property !== "extensions.downloads.ai_provider" && entry.property !== "extensions.downloads.enable_debug"
          ? "Provider & Model"
          : "";
      const groupName = SETTING_GROUPS[entry.property] ?? defaultGroup;
      const grp = getOrCreateGroup(currentSection, groupName);

      const row = make("div", "zia-set-row", grp.box);
      row.classList.toggle("sub", !!entry.conditions);
      const text = make("div", "zia-set-text", row);
      const [name, detail] = settingName(entry);
      const label = make("div", "zia-set-label", text);
      make("span", "zia-set-label-text", label, name);

      const modDot = make("span", "zia-set-mod-dot", label);
      modDot.title = "Modified from default";
      modDot.hidden = true;

      const isNew = news.fresh.has(entry.property);
      if (isNew) {
        make("span", "zia-set-new", label, "New");
        row.dataset.property = entry.property;
        currentSection.link.classList.add("new");
      }
      if (detail) {
        make("div", "zia-set-desc", text, detail);
      }

      const trailing = make("div", "zia-set-trailing", row);
      const resetBtn = make("button", "zia-set-row-reset", trailing);
      resetBtn.type = "button";
      resetBtn.title = "Reset to default";
      resetBtn.setAttribute("aria-label", `Reset ${name} to default`);
      resetBtn.hidden = true;
      icon(resetBtn, "M4 12a8 8 0 1 0 2.3-5.6L4 8.7M4 4v4.7h4.7");
      resetBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        if (entry.defaultValue !== undefined) {
          writeSetting(list, entry.property, entry.defaultValue);
        }
      });

      let control;
      let kind = entry.type;

      if (entry.type === "checkbox" && ACTION_BUTTONS[entry.property]) {
        kind = "action";
        control = make("button", "zia-set-action", trailing, ACTION_BUTTONS[entry.property]);
        control.type = "button";
        control.addEventListener("click", (event) => {
          event.stopPropagation();
          writeSetting(list, entry.property, true);
          const original = ACTION_BUTTONS[entry.property];
          control.textContent = "Opened";
          control.classList.add("done");
          setTimeout(() => {
            if (control.isConnected) {
              control.textContent = original;
              control.classList.remove("done");
            }
          }, 1200);
        });
      } else if (entry.type === "checkbox") {
        control = make("button", "zia-set-switch", trailing);
        control.type = "button";
        control.setAttribute("role", "switch");
        control.addEventListener("click", (event) => {
          event.stopPropagation();
          writeSetting(list, entry.property, control.getAttribute("aria-checked") !== "true");
        });
        row.addEventListener("click", () => control.click());
      } else if (entry.type === "dropdown" && SEGMENTED_CONTROLS[entry.property]) {
        kind = "segmented";
        const labels = SEGMENTED_CONTROLS[entry.property];
        control = make("div", "zia-set-seg", trailing);
        control.setAttribute("role", "radiogroup");
        for (const option of entry.options || []) {
          const btn = make("button", "zia-set-seg-btn", control, labels[option.value] || option.label);
          btn.type = "button";
          btn.setAttribute("role", "radio");
          btn.dataset.value = option.value;
          btn.addEventListener("click", (event) => {
            event.stopPropagation();
            writeSetting(list, entry.property, option.value);
          });
        }
      } else if (entry.type === "dropdown") {
        const wrap = make("div", "zia-set-select-wrap", trailing);
        control = make("select", "zia-set-select", wrap);
        setOptions(control, entry.options || []);
        control.addEventListener("change", () => writeSetting(list, entry.property, control.value));
        icon(wrap, "M6 9l6 6 6-6");
      } else if (entry.type === "string") {
        const isSecret = /api_key/i.test(entry.property);
        const wrap = make("div", "zia-set-field-wrap", trailing);
        control = make("input", "zia-set-field", wrap);
        control.type = isSecret ? "password" : "text";
        control.placeholder = entry.placeholder || "";
        control.spellcheck = false;
        control.setAttribute("autocomplete", "off");
        control.addEventListener("change", () => writeSetting(list, entry.property, control.value));
        if (isSecret) {
          const eye = make("button", "zia-set-field-eye", wrap);
          eye.type = "button";
          eye.setAttribute("aria-label", "Toggle visibility");
          icon(eye, "M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z");
          eye.addEventListener("click", (event) => {
            event.stopPropagation();
            const reveal = control.type === "password";
            control.type = reveal ? "text" : "password";
            eye.classList.toggle("revealed", reveal);
          });
        }
      } else {
        row.remove();
        continue;
      }

      control.setAttribute("aria-label", name);
      const words = `${name} ${detail} ${entry.label} ${entry.description || ""} ${currentSection.label} ${groupName}${isNew ? " new" : ""}`.toLowerCase();
      const one = { entry, kind, row, control, modDot, resetBtn, words, section: currentSection };
      rows.push(one);
      currentSection.rows.push(one);
      grp.rows.push(one);
    }

    const emptyBox = make("div", "zia-set-none", listEl);
    icon(emptyBox, "M10.5 4.5a6 6 0 1 0 0 12a6 6 0 0 0 0-12zM19.5 19.5l-4.5-4.5");
    make("div", "zia-set-none-title", emptyBox, "No matching settings");
    make("div", "zia-set-none-sub", emptyBox, "Try a different keyword or clear the search filter.");

    // Reset active section handler
    resetSectionBtn.addEventListener("click", () => {
      if (!activeSection) {
        return;
      }
      for (const one of activeSection.rows) {
        if (one.kind !== "action" && one.entry.defaultValue !== undefined && !isDefaultValue(one.entry, values[one.entry.property])) {
          writeSetting(list, one.entry.property, one.entry.defaultValue);
        }
      }
    });

    // ---------- visibility & active-page rendering
    const show = () => {
      const query = search.value.trim().toLowerCase();
      const searching = query.length > 0;
      clearSearch.hidden = !searching;
      card.classList.toggle("searching", searching);

      let matchCount = 0;
      let anyVisible = false;

      for (const one of rows) {
        const allowed = !one.entry.conditions || holds(one.entry.conditions, one.entry.operator || "OR");
        if (searching) {
          const matched = query.split(/\s+/).every((word) => one.words.includes(word));
          one.row.hidden = !matched;
          one.row.classList.toggle("off", matched && !allowed);
          if (matched) {
            matchCount++;
          }
        } else {
          const inActive = one.section === activeSection;
          one.row.hidden = !inActive || !allowed;
          one.row.classList.remove("off");
          if (inActive && allowed && one.row.dataset.property) {
            seenNow.add(one.row.dataset.property);
          }
        }
      }

      for (const part of sections) {
        let secModified = 0;
        for (const one of part.rows) {
          if (one.kind !== "action" && one.entry.defaultValue !== undefined && !isDefaultValue(one.entry, values[one.entry.property])) {
            secModified++;
          }
        }
        part.badge.textContent = String(secModified);
        part.badge.hidden = secModified === 0;

        for (const grp of part.groups.values()) {
          const hasRows = grp.rows.some((one) => !one.row.hidden);
          grp.wrap.hidden = !hasRows;
        }

        const visible = part.rows.some((one) => !one.row.hidden);
        part.el.hidden = searching ? !visible : part !== activeSection;
        if (searching) {
          anyVisible ||= visible;
        } else if (part === activeSection) {
          anyVisible = true;
        }
      }

      if (searching) {
        headTitle.textContent = "Search results";
        headMeta.textContent = matchCount === 1 ? "1 matching setting across all categories" : `${matchCount} matching settings across all categories`;
        resetSectionBtn.hidden = true;
      } else if (activeSection) {
        headTitle.textContent = activeSection.label;
        headMeta.textContent = activeSection.meta.desc;
        const activeModified = activeSection.rows.some(
          (one) => one.kind !== "action" && one.entry.defaultValue !== undefined && !isDefaultValue(one.entry, values[one.entry.property])
        );
        resetSectionBtn.hidden = !activeModified;
      }

      listEl.classList.toggle("empty", !anyVisible);
    };

    const fill = () => {
      values = settingValues(list);
      for (const one of rows) {
        const value = values[one.entry.property];
        const modified = one.kind !== "action" && one.entry.defaultValue !== undefined && !isDefaultValue(one.entry, value);
        one.modDot.hidden = !modified;
        one.resetBtn.hidden = !modified;

        if (one.kind === "checkbox") {
          one.control.setAttribute("aria-checked", String(!!value));
          continue;
        }
        if (one.kind === "action") {
          continue;
        }
        if (one.kind === "segmented") {
          for (const btn of one.control.children) {
            const checked = btn.dataset.value === (value ?? "");
            btn.setAttribute("aria-checked", String(checked));
            btn.classList.toggle("active", checked);
          }
          continue;
        }
        // (a saved choice that isn't in the list, a model fetched in Sine's page say, is added
        // to it: the dropdown showed empty)
        if (one.entry.type === "dropdown" && value && ![...one.control.options].some((option) => option.value === value)) {
          make("option", null, one.control, value).value = value;
        }
        if (document.activeElement !== one.control) {
          one.control.value = value ?? "";
        }
      }
      show();
      fillModels();
    };

    // Live AI model lists (tidy-downloads-models.js)
    const fillModels = () => {
      const lists = window.ziaTidyModels;
      for (const one of rows) {
        if (one.kind !== "dropdown" || one.row.hidden || !lists?.handles(one.entry.property)) {
          continue;
        }
        lists
          .modelsFor(one.entry.property)
          .then((models) => {
            if (!models?.length || !one.control.isConnected || document.activeElement === one.control) {
              return;
            }
            const value = values[one.entry.property];
            setOptions(one.control, models);
            if (value && !models.some((model) => model.value === value)) {
              make("option", null, one.control, value).value = value;
            }
            one.control.value = value ?? "";
          })
          .catch((err) => noteError("settings page: models", err));
      }
    };

    if (activeSection) {
      selectSection(activeSection);
    }
    fill();

    search.addEventListener("input", () => {
      show();
      listEl.scrollTop = 0;
    });
    clearSearch.addEventListener("click", () => {
      search.value = "";
      show();
      search.focus();
    });

    // ---------- live pref sync while open
    let refresh = 0;
    const onPref = () => {
      refresh ||= requestAnimationFrame(() => {
        refresh = 0;
        fill();
      });
    };
    const watched = Object.keys(values);
    for (const property of watched) {
      Services.prefs.addObserver(property, onPref);
    }

    // ---------- keyboard & closing
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (search.value) {
          search.value = "";
          show();
        } else {
          close();
        }
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        event.stopPropagation();
        search.focus();
        search.select();
      } else if (!search.value && document.activeElement !== search && (event.key === "ArrowDown" || event.key === "ArrowUp") && nav.contains(document.activeElement)) {
        event.preventDefault();
        const idx = sections.indexOf(activeSection);
        const next = sections[(idx + (event.key === "ArrowDown" ? 1 : -1) + sections.length) % sections.length];
        if (next) {
          selectSection(next);
          next.link.focus();
        }
      }
    };
    const close = () => {
      if (overlay.hasAttribute("closing")) {
        return;
      }
      overlay.setAttribute("closing", "");
      window.removeEventListener("keydown", onKey, true);
      if (seenNow.size) {
        const seen = news.stamped
          .map((entry) => entry.property)
          .filter((property) => seenNow.has(property) || news.seen.includes(property));
        Services.prefs.setStringPref(NEW_SEEN_PREF, seen.join(","));
      }
      for (const property of watched) {
        Services.prefs.removeObserver(property, onPref);
      }
      setTimeout(() => {
        try {
          overlay.hidePopover?.();
        } catch (err) {}
        overlay.remove();
      }, 260);
      gBrowser.selectedBrowser?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    closeButton.addEventListener("click", close);
    scrim.addEventListener("mousedown", (event) => {
      if (event.target === scrim) {
        close();
      }
    });
    window.addEventListener("unload", close, { once: true });

    document.documentElement.appendChild(overlay);
    try {
      overlay.showPopover();
    } catch (err) {
      noteError("settings page: top layer", err);
    }
    requestAnimationFrame(() => {
      overlay.setAttribute("shown", "");
      search.focus();
    });
  }

  // "Zia Tweaks" in the ⋯ menu, under Firefox's own Settings (the menu is built the
  // first time it opens)
  function addSettingsMenuItem() {
    const popup = document.getElementById("appMenu-popup");
    popup?.addEventListener("popupshowing", () => {
      const settings = document.getElementById("appMenu-settings-button");
      if (!settings || document.getElementById("zia-settings-menu-button")) {
        return;
      }
      const item = document.createXULElement("toolbarbutton");
      item.id = "zia-settings-menu-button";
      item.className = "subviewbutton";
      item.setAttribute("label", "Zia Tweaks");
      item.addEventListener("command", () => {
        PanelUI.hide();
        showZiaSettings().catch((err) => noteError("settings page: open", err));
      });
      settings.after(item);
    });
  }
