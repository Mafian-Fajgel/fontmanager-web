/* ============================================================
   FontManager — webový katalóg fontov
   Dáta: data/fonts.js (window.FONT_DATA)
   ============================================================ */
(() => {
  "use strict";

  const DATA = window.FONT_DATA;
  const FONTS = (DATA && Array.isArray(DATA.fonts)) ? DATA.fonts : [];
  const LANGS = (DATA && Array.isArray(DATA.langs)) ? DATA.langs : [];
  const FS_CSS = (DATA && DATA.fontshareCss) || {};

  const PAGE = 48;
  const WEIGHT_NAMES = {
    100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular",
    500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black",
  };

  const $ = (id) => document.getElementById(id);
  const els = {
    q: $("q"), clearQ: $("clearQ"), src: $("src"), cat: $("cat"), lang: $("lang"),
    weight: $("weight"), sort: $("sort"), sample: $("sample"), count: $("count"),
    reset: $("resetBtn"), grid: $("grid"), empty: $("empty"), more: $("moreBtn"),
    quick: $("quickCats"), statTop: $("statTop"), theme: $("themeBtn"),
    modal: $("modal"), mTitle: $("mTitle"), mSource: $("mSource"), mSub: $("mSub"),
    mWeb: $("mWeb"), mDl: $("mDl"), mSample: $("mSample"), mAlpha: $("mAlpha"),
    mWeight: $("mWeight"), mSize: $("mSize"), mSizeVal: $("mSizeVal"), mText: $("mText"),
    mInfo: $("mInfo"), mCopy: $("mCopy"), toast: $("toast"),
  };

  const state = {
    q: "",
    src: "all",
    cat: "all",
    lang: LANGS.length ? LANGS[0].name : "all",
    weight: 400,
    sort: "az",
    sample: "",
    shown: 0,
    filtered: [],
  };

  const loadedCss = new Set();
  const cardFonts = new WeakMap();
  const cardsByKey = new Map(); // key -> Set<Element>
  let modalFont = null;
  let modalWeight = 400;
  let lastFocus = null;
  let toastTimer = 0;
  let searchTimer = 0;

  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const fmt = new Intl.NumberFormat("sk-SK");
  const fkey = (font) => `${font.src}:${font.id}`;

  /* -------------------------------------------------- pomocné */
  function activeLang() {
    return LANGS.find((l) => l.name === state.lang) || LANGS[0] || { sample: "Lorem ipsum", subset: "all" };
  }

  function previewSample() {
    const custom = state.sample.trim();
    return custom || activeLang().sample;
  }

  function alphabetText() {
    const lang = activeLang();
    const sample = lang.sample || "";
    const own = [...new Set(
      [...sample].filter((ch) => /[^\x00-\x7F]/.test(ch) && /\p{L}/u.test(ch))
    )].sort().join("");
    const lines = [
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
      "abcdefghijklmnopqrstuvwxyz",
      "0123456789 .,;:!?@&#%()€$",
    ];
    if (own) lines.push(own);
    return lines.join("\n");
  }

  function weightLabel(w) {
    return WEIGHT_NAMES[w] ? `${w} · ${WEIGHT_NAMES[w]}` : String(w);
  }

  function nearestWeight(font, wanted) {
    const list = (font.weights && font.weights.length) ? font.weights : [400];
    let best = list[0];
    for (const w of list) {
      if (Math.abs(w - wanted) < Math.abs(best - wanted)) best = w;
    }
    return best;
  }

  function familyCss(font) {
    return `"${String(font.family).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }

  function sourceClass(origin) {
    if (origin === "Google Fonts") return "google";
    if (origin === "Fontshare") return "fontshare";
    if (origin === "League of Moveable Type") return "league";
    return "fontsource";
  }

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* -------------------------------------------------- načítanie fontov */
  function markReady(font) {
    const set = cardsByKey.get(fkey(font));
    if (set) set.forEach((card) => card.classList.add("ready"));
  }

  function afterFontLoaded(font, weight) {
    const family = familyCss(font);
    const spec = `${weight} 24px ${family}`;
    const wait = new Promise((resolve) => setTimeout(resolve, 2500));
    const load = document.fonts
      ? document.fonts.load(spec, previewSample().slice(0, 40)).catch(() => [])
      : Promise.resolve([]);
    return Promise.race([load, wait]).then(() => markReady(font));
  }

  function ensureFont(font, wanted) {
    const weight = nearestWeight(font, wanted);
    const key = font.src === "fontshare" ? `fs:${font.id}` : `fss:${font.id}:${weight}`;

    if (loadedCss.has(key)) {
      markReady(font);
      return Promise.resolve();
    }
    loadedCss.add(key);

    if (font.src === "fontshare") {
      const css = FS_CSS[font.id];
      if (!css) return Promise.resolve();
      const style = document.createElement("style");
      style.dataset.font = font.id;
      style.textContent = css;
      document.head.appendChild(style);
      return afterFontLoaded(font, weight);
    }

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://cdn.jsdelivr.net/npm/@fontsource/${encodeURIComponent(font.id)}@latest/${weight}.css`;
    const done = new Promise((resolve) => {
      link.onload = resolve;
      link.onerror = resolve;
    });
    document.head.appendChild(link);
    return done.then(() => afterFontLoaded(font, weight));
  }

  /* -------------------------------------------------- karty */
  const fontObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const font = cardFonts.get(entry.target);
      if (!font) continue;
      fontObserver.unobserve(entry.target);
      ensureFont(font, state.weight);
    }
  }, { rootMargin: "500px 0px" });

  function makeCard(font) {
    const weight = nearestWeight(font, state.weight);
    const card = make("article", "card");
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${font.family} – otvoriť detail fontu`);
    card.dataset.origin = font.origin;
    card.dataset.cat = font.cat;

    const preview = make("div", "preview");
    preview.style.fontFamily = `${familyCss(font)}, "Segoe UI", sans-serif`;
    preview.style.fontWeight = String(weight);

    const sample = make("div", "sample", previewSample());
    const alpha = make("div", "alpha", alphabetText());
    preview.append(sample, alpha);

    const meta = make("div", "meta");
    const dot = make("span", `dot src-${sourceClass(font.origin)}`);
    const info = make("div", "meta-info");
    info.append(
      make("h3", null, font.family),
      make("p", "card-sub", `${font.origin} · ${font.cat} · ${weightLabel(weight)}`)
    );
    const arrow = make("span", "card-arrow");
    arrow.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>';

    meta.append(dot, info, arrow);
    card.append(preview, meta);

    card.addEventListener("click", () => openModal(font));
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openModal(font);
      }
    });

    cardFonts.set(card, font);
    const key = fkey(font);
    if (!cardsByKey.has(key)) cardsByKey.set(key, new Set());
    cardsByKey.get(key).add(card);

    fontObserver.observe(card);
    return card;
  }

  /* -------------------------------------------------- filtrovanie + render */
  function computeFiltered() {
    const q = norm(state.q);
    const subset = activeLang().subset;
    const list = FONTS.filter((font) => {
      if (state.src !== "all" && font.origin !== state.src) return false;
      if (state.cat !== "all" && font.cat !== state.cat) return false;
      if (subset && subset !== "all" && !(font.subsets || []).includes(subset)) return false;
      if (q) {
        const hay = norm(`${font.family} ${font.id} ${font.origin} ${font.cat}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    state.filtered = state.sort === "za" ? list.slice().reverse() : list;
  }

  function updateCount() {
    const total = state.filtered.length;
    if (!total) {
      els.count.innerHTML = "Nenašli sa žiadne fonty";
    } else {
      els.count.innerHTML = `Zobrazených <b>${fmt.format(state.shown)}</b> z <b>${fmt.format(total)}</b> fontov`;
    }
    els.empty.hidden = total !== 0;
  }

  function updateMore() {
    els.more.hidden = state.shown >= state.filtered.length;
  }

  function renderNext(count = PAGE) {
    const slice = state.filtered.slice(state.shown, state.shown + count);
    if (!slice.length) return;
    const frag = document.createDocumentFragment();
    for (const font of slice) frag.append(makeCard(font));
    els.grid.append(frag);
    state.shown += slice.length;
    updateCount();
    updateMore();
  }

  function applyFilters(reset = true) {
    computeFiltered();
    if (reset) {
      state.shown = 0;
      els.grid.replaceChildren();
      cardsByKey.clear();
    }
    if (state.filtered.length) {
      if (reset) renderNext();
      else {
        updateCount();
        updateMore();
      }
    } else {
      updateCount();
      updateMore();
    }
    const active = state.q || state.src !== "all" || state.cat !== "all" ||
      state.lang !== (LANGS[0] && LANGS[0].name) || state.weight !== 400 ||
      state.sort !== "az" || state.sample.trim() !== "";
    els.reset.hidden = !active;
    syncChips();
  }

  function updateCardTexts() {
    const sample = previewSample();
    const alpha = alphabetText();
    document.querySelectorAll(".card").forEach((card) => {
      const font = cardFonts.get(card);
      if (!font) return;
      card.querySelector(".sample").textContent = sample;
      card.querySelector(".alpha").textContent = alpha;
    });
  }

  function updateCardWeights() {
    document.querySelectorAll(".card").forEach((card) => {
      const font = cardFonts.get(card);
      if (!font) return;
      const weight = nearestWeight(font, state.weight);
      const preview = card.querySelector(".preview");
      preview.style.fontWeight = String(weight);
      const sub = card.querySelector(".card-sub");
      if (sub) sub.textContent = `${card.dataset.origin} · ${card.dataset.cat} · ${weightLabel(weight)}`;
      ensureFont(font, state.weight);
    });
  }

  /* -------------------------------------------------- ovládanie */
  function populateControls() {
    const sources = new Map();
    for (const font of FONTS) sources.set(font.origin, (sources.get(font.origin) || 0) + 1);
    const srcOpts = [new Option("Všetky zdroje", "all")];
    [...sources.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "sk"))
      .forEach(([name, count]) => srcOpts.push(new Option(`${name} (${fmt.format(count)})`, name)));
    els.src.append(...srcOpts);

    for (const lang of LANGS) els.lang.append(new Option(lang.name, lang.name));

    const weightOpts = [];
    for (let w = 100; w <= 900; w += 100) weightOpts.push(new Option(weightLabel(w), String(w)));
    els.weight.append(...weightOpts);
    els.weight.value = String(state.weight);

    els.src.value = state.src;
    els.cat.value = state.cat;
    els.lang.value = state.lang;
    els.sort.value = state.sort;
    els.sample.value = state.sample;
    els.sample.placeholder = activeLang().sample.slice(0, 90);

    const cats = ["Všetky", "Pätkové", "Bezpätkové", "Monospace", "Písané", "Dekoratívne"];
    for (const name of cats) {
      const chip = make("button", "chip", name);
      chip.type = "button";
      chip.dataset.cat = name === "Všetky" ? "all" : name;
      chip.addEventListener("click", () => {
        state.cat = chip.dataset.cat;
        els.cat.value = state.cat;
        applyFilters();
      });
      els.quick.append(chip);
    }
  }

  function syncChips() {
    els.quick.querySelectorAll(".chip").forEach((chip) => {
      chip.classList.toggle("on", chip.dataset.cat === state.cat);
    });
  }

  /* -------------------------------------------------- modal */
  function openModal(font) {
    modalFont = font;
    lastFocus = document.activeElement;
    const weight = nearestWeight(font, state.weight);
    modalWeight = weight;

    els.mTitle.textContent = font.family;
    els.mSource.textContent = font.origin;
    els.mSource.className = `badge src-${sourceClass(font.origin)}`;
    const styleCount = (font.weights || []).length;
    els.mSub.textContent = `${font.cat} · ${styleCount} ${styleCount === 1 ? "hrúbka" : styleCount < 5 ? "hrúbky" : "hrúbok"} · ${(font.subsets || []).length} jazykových sád`;
    els.mWeb.href = font.web || "#";
    els.mDl.href = font.dl || font.web || "#";
    els.mDl.hidden = !(font.dl || font.web);

    els.mWeight.replaceChildren();
    for (const w of (font.weights || [400])) {
      els.mWeight.append(new Option(weightLabel(w), String(w)));
    }
    els.mWeight.value = String(weight);

    els.mSize.value = "64";
    els.mSizeVal.textContent = "64 px";
    els.mText.value = state.sample || activeLang().sample;

    const info = [
      ["Zdroj", font.origin],
      ["Kategória", font.cat],
      ["Hrúbky", (font.weights || []).join(", ")],
      ["Licencia", font.license || "podľa Fontshare"],
      ["Variabilný", font.variable ? "áno" : "nie"],
      ["Jazykové sady", (font.subsets || []).slice(0, 6).join(", ") + ((font.subsets || []).length > 6 ? ` +${font.subsets.length - 6}` : "")],
    ];
    els.mInfo.replaceChildren();
    for (const [label, value] of info) {
      const item = make("div", "info-item");
      item.append(make("span", null, label), make("strong", null, value));
      els.mInfo.append(item);
    }

    els.modal.hidden = false;
    document.body.classList.add("lock");
    drawModal();
    ensureFont(font, weight).then(() => drawModal());

    requestAnimationFrame(() => {
      const close = els.modal.querySelector(".dialog-close");
      if (close) close.focus();
    });
  }

  function drawModal() {
    if (!modalFont) return;
    const sample = els.mText.value.trim() || activeLang().sample;
    const size = Number(els.mSize.value) || 64;
    els.mSample.style.fontFamily = `${familyCss(modalFont)}, "Segoe UI", sans-serif`;
    els.mSample.style.fontWeight = String(modalWeight);
    els.mSample.style.fontSize = `${size}px`;
    els.mSample.textContent = sample;
    els.mAlpha.style.fontFamily = `${familyCss(modalFont)}, "Segoe UI", sans-serif`;
    els.mAlpha.style.fontSize = `${Math.max(16, Math.min(30, Math.round(size * 0.42)))}px`;
    els.mAlpha.textContent = alphabetText();
    els.mSizeVal.textContent = `${size} px`;
  }

  function closeModal() {
    els.modal.hidden = true;
    document.body.classList.remove("lock");
    modalFont = null;
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  function cssSnippet(font, weight) {
    const family = String(font.family).replace(/'/g, "\\'");
    const importUrl = font.src === "fontshare"
      ? `https://api.fontshare.com/v2/css?f[]=${font.id}@${weight}&display=swap`
      : `https://cdn.jsdelivr.net/npm/@fontsource/${font.id}@latest/${weight}.css`;
    return `@import url('${importUrl}');\n\n.my-text {\n  font-family: '${family}', sans-serif;\n  font-weight: ${weight};\n}`;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); } catch (_) { /* ignore */ }
    area.remove();
  }

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("on"), 2300);
  }

  /* -------------------------------------------------- udalosti */
  function bindEvents() {
    els.q.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.q = els.q.value;
        els.clearQ.hidden = !state.q;
        applyFilters();
      }, 130);
    });

    els.clearQ.addEventListener("click", () => {
      els.q.value = "";
      state.q = "";
      els.clearQ.hidden = true;
      els.q.focus();
      applyFilters();
    });

    els.src.addEventListener("change", () => { state.src = els.src.value; applyFilters(); });
    els.cat.addEventListener("change", () => { state.cat = els.cat.value; applyFilters(); });
    els.sort.addEventListener("change", () => { state.sort = els.sort.value; applyFilters(); });

    els.lang.addEventListener("change", () => {
      state.lang = els.lang.value;
      els.sample.placeholder = activeLang().sample.slice(0, 90);
      updateCardTexts();
      if (modalFont) drawModal();
      applyFilters();
    });

    els.weight.addEventListener("change", () => {
      state.weight = Number(els.weight.value);
      updateCardWeights();
      if (modalFont) {
        modalWeight = nearestWeight(modalFont, state.weight);
        els.mWeight.value = String(modalWeight);
        ensureFont(modalFont, modalWeight).then(() => drawModal());
      }
    });

    let sampleTimer = 0;
    els.sample.addEventListener("input", () => {
      clearTimeout(sampleTimer);
      sampleTimer = setTimeout(() => {
        state.sample = els.sample.value;
        updateCardTexts();
        applyFilters(false);
      }, 120);
    });

    els.reset.addEventListener("click", resetAll);
    els.more.addEventListener("click", () => renderNext());

    els.theme.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("fm-theme", next); } catch (_) { /* ignore */ }
    });

    els.modal.addEventListener("click", (event) => {
      if (event.target.closest("[data-close]")) closeModal();
    });

    els.mWeight.addEventListener("change", () => {
      if (!modalFont) return;
      modalWeight = Number(els.mWeight.value);
      ensureFont(modalFont, modalWeight).then(() => drawModal());
      drawModal();
    });

    els.mSize.addEventListener("input", drawModal);
    els.mText.addEventListener("input", drawModal);

    els.mCopy.addEventListener("click", () => {
      if (!modalFont) return;
      copyText(cssSnippet(modalFont, modalWeight));
      toast("CSS skopírované do schránky");
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (!els.modal.hidden) closeModal();
        else if (document.activeElement === els.q && els.q.value) {
          els.q.value = "";
          state.q = "";
          els.clearQ.hidden = true;
          applyFilters();
        }
      }
      const tag = (event.target.tagName || "").toLowerCase();
      const typing = tag === "input" || tag === "textarea" || tag === "select";
      if (event.key === "/" && !typing) {
        event.preventDefault();
        els.q.focus();
      }
    });

    const moreObserver = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        if (state.shown < state.filtered.length) renderNext();
      }
    }, { rootMargin: "320px 0px" });
    moreObserver.observe(els.more.parentElement);
  }

  function resetAll() {
    state.q = "";
    state.src = "all";
    state.cat = "all";
    state.lang = LANGS.length ? LANGS[0].name : "all";
    state.weight = 400;
    state.sort = "az";
    state.sample = "";
    els.q.value = "";
    els.clearQ.hidden = true;
    els.src.value = "all";
    els.cat.value = "all";
    els.lang.value = state.lang;
    els.weight.value = "400";
    els.sort.value = "az";
    els.sample.value = "";
    els.sample.placeholder = activeLang().sample.slice(0, 90);
    applyFilters();
    updateCardWeights();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* -------------------------------------------------- štart */
  function init() {
    if (!FONTS.length) {
      els.count.textContent = "Katalóg sa nepodarilo načítať. Skontrolujte súbor data/fonts.js.";
      return;
    }

    try {
      const stored = localStorage.getItem("fm-theme");
      if (stored === "light" || stored === "dark") document.documentElement.dataset.theme = stored;
    } catch (_) { /* ignore */ }

    populateControls();
    bindEvents();

    const origins = new Set(FONTS.map((f) => f.origin));
    els.statTop.textContent = `${fmt.format(FONTS.length)} fontov · ${origins.size} zdroje`;
    document.title = `FontManager — ${fmt.format(FONTS.length)} fontov so živým náhľadom`;

    applyFilters();
  }

  init();
})();
