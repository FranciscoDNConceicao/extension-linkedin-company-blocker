(() => {
  "use strict";
  const api = typeof browser !== "undefined" ? browser : chrome;

  let settings = { enabled: true, mode: "hide", companies: [], keywords: [] };

  // ---------- utilitários ----------
  const norm = (s) =>
    (s || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9+#&]+/g, " ")
      .trim();

  // "contém como palavra(s) inteira(s)", sem acentos e sem maiúsculas
  const containsTerm = (text, term) => {
    const t = norm(term);
    if (!t) return false;
    return (" " + norm(text) + " ").includes(" " + t + " ");
  };

  const firstLine = (s) =>
    (s || "").split("\n").map((x) => x.trim()).filter(Boolean)[0] || "";

  // ---------- seletores (vários, porque o LinkedIn muda o HTML com frequência) ----------
  const CARD_SEL = [
    "li[data-occludable-job-id]",
    "div[data-job-id]",
    ".job-card-container",
    ".jobs-search-results__list-item",
    ".scaffold-layout__list-item",
    ".jobs-job-board-list__item",
    ".job-search-card",
    ".base-search-card",
    ".discovery-templates-entity-item",
  ].join(",");

  const COMPANY_SEL = [
    ".artdeco-entity-lockup__subtitle",
    ".job-card-container__primary-description",
    ".job-card-container__company-name",
    ".job-card-list__company-name",
    ".base-search-card__subtitle",
    ".job-search-card__subtitle",
  ].join(",");

  const TITLE_SEL = [
    ".job-card-list__title--link",
    ".job-card-list__title",
    ".job-card-container__link",
    ".artdeco-entity-lockup__title",
    ".base-search-card__title",
    ".job-search-card__title",
    'a[href*="/jobs/view/"]',
    'a[href*="currentJobId="]',
  ].join(",");

  const JOB_LINK_SEL = 'a[href*="/jobs/view/"], a[href*="currentJobId="]';
  const jobIdOf = (a) => {
    const h = a.getAttribute("href") || "";
    const m = h.match(/\/jobs\/view\/(?:[^/?]*-)?(\d+)/) || h.match(/currentJobId=(\d+)/);
    return m ? m[1] : h;
  };

  // sobe a partir do link da vaga até ao maior bloco que só contém esta vaga
  function cardFromLink(a) {
    const id = jobIdOf(a);
    let el = a;
    while (el.parentElement && el.parentElement !== document.body && el.parentElement.tagName !== "MAIN") {
      const p = el.parentElement;
      const other = [...p.querySelectorAll(JOB_LINK_SEL)].some((x) => jobIdOf(x) !== id);
      if (other) break;
      el = p;
    }
    return el === a ? null : el;
  }

  // ---------- deteção por texto: a linha "Empresa • Localização" ----------
  const BULLET_LINE = /^\s*(.{1,80}?)\s+•\s+\S.*$/;
  const hasBulletLine = (el) =>
    [...el.querySelectorAll("*")].some((x) => {
      const t = (x.textContent || "").trim();
      return t.length < 150 && BULLET_LINE.test(t);
    });

  // sobe até ao elemento que é "um item de uma lista de vagas":
  // o pai tem outro filho que também contém uma linha "Empresa • Localização"
  function listItemOf(el) {
    let a = el;
    for (let i = 0; i < 25 && a.parentElement; i++) {
      const p = a.parentElement;
      if (p === document.body || p.tagName === "MAIN") return null;
      const siblings = [...p.children].filter((c) => c !== a);
      if (siblings.some((c) => (c.textContent || "").includes("•") && hasBulletLine(c))) {
        return (a.textContent || "").length < 2500 ? a : null;
      }
      a = p;
    }
    return null;
  }

  function heuristicCards(set) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeValue && n.nodeValue.includes("•") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
    });
    const seen = new Set();
    let n;
    while ((n = walker.nextNode())) {
      let line = n.parentElement;
      if (!line || seen.has(line)) continue;
      // o texto pode estar partido em vários <span>: sobe até ter a linha completa
      while (
        line.parentElement &&
        !BULLET_LINE.test((line.textContent || "").trim()) &&
        (line.parentElement.textContent || "").trim().length < 150
      ) line = line.parentElement;
      seen.add(line);
      const txt = (line.textContent || "").trim();
      const m = txt.length < 150 && txt.match(BULLET_LINE);
      if (!m) continue;
      const card = listItemOf(line);
      if (!card) continue;
      if (!card.dataset.ljbCompanyHint) card.dataset.ljbCompanyHint = m[1].trim();
      set.add(card);
    }
  }

  // ---------- deteção pelo botão "Fechar vaga de …" (LinkedIn novo) ----------
  const DISMISS_SEL = [
    'button[aria-label^="Fechar vaga de"]',
    'button[aria-label^="Ignorar vaga"]',
    'button[aria-label^="Dismiss"][aria-label*="job"]',
    'button[aria-label^="Descartar"]',
  ].join(",");
  const DISMISS_PREFIX = /^(fechar vaga de|ignorar vaga de|descartar vaga de|dismiss)\s+/i;

  function dismissCards(set) {
    document.querySelectorAll(DISMISS_SEL).forEach((btn) => {
      // sobe até ao bloco que só contém este botão de fechar
      let a = btn;
      while (a.parentElement && a.parentElement !== document.body && a.parentElement.tagName !== "MAIN") {
        const p = a.parentElement;
        if ([...p.querySelectorAll(DISMISS_SEL)].some((b) => b !== btn)) break;
        a = p;
      }
      if (a === btn) return;
      const title = (btn.getAttribute("aria-label") || "").replace(DISMISS_PREFIX, "").replace(/\s+job$/i, "").trim();
      if (title) a.dataset.ljbTitleHint = title;
      // empresa = o primeiro <p> com texto a seguir ao <p> do título
      const ps = [...a.querySelectorAll("p")].filter((x) => (x.textContent || "").trim());
      const i = ps.findIndex((x) => title && (x.textContent || "").includes(title));
      const next = i >= 0 ? ps[i + 1] : null;
      if (next) {
        const c = next.textContent.trim().split(/\s+[·•|]\s+/)[0].trim();
        if (c && c.length < 100) a.dataset.ljbCompanyHint = c;
      }
      set.add(a);
    });
  }

  // ---------- encontrar cartões ----------
  function findCards() {
    const set = new Set();
    document.querySelectorAll(CARD_SEL).forEach((el) => {
      // sobe até ao cartão mais exterior, para não tratar o mesmo cartão duas vezes
      let c = el;
      let up = c.parentElement && c.parentElement.closest(CARD_SEL);
      while (up) {
        c = up;
        up = c.parentElement && c.parentElement.closest(CARD_SEL);
      }
      set.add(c);
    });
    // recurso: em páginas de vagas, qualquer <li> com link para uma vaga
    if (location.pathname.startsWith("/jobs")) {
      document.querySelectorAll(JOB_LINK_SEL).forEach((a) => {
        if (a.closest(CARD_SEL) || a.closest(".ljb-card")) return;
        if (a.closest(".jobs-search__job-details, .jobs-details, .job-view-layout")) return; // painel de detalhe
        const card = cardFromLink(a);
        if (card) set.add(card);
      });
      heuristicCards(set);
    }
    dismissCards(set);
    // remover cartões que estão dentro de outro cartão
    const all = [...set];
    return all.filter((c) => !all.some((o) => o !== c && o.contains(c)));
  }

  // ---------- extrair título e empresa ----------
  function extract(card) {
    let title = "";
    let company = "";

    const tEl = card.querySelector(TITLE_SEL);
    if (tEl) {
      // o LinkedIn por vezes duplica o texto num span escondido; a 1.ª linha / aria-label chegam
      title = firstLine(tEl.getAttribute("aria-label")) || firstLine(tEl.innerText) || firstLine(tEl.textContent);
    }

    const cEl = card.querySelector(COMPANY_SEL);
    if (cEl) {
      company = firstLine(cEl.innerText) || firstLine(cEl.textContent);
      company = company.split(/\s+[·•|]\s+/)[0].trim();
    }

    if (card.dataset.ljbTitleHint && (!title || title.length > 150)) title = card.dataset.ljbTitleHint;
    if (card.dataset.ljbCompanyHint && (!company || company.length > 100)) company = card.dataset.ljbCompanyHint;

    // recurso para o título: a primeira linha do cartão que não seja a empresa
    if (!title && !card.classList.contains("ljb-hidden")) {
      const lines = (card.innerText || "").split("\n").map((x) => x.trim()).filter(Boolean);
      title = lines.find((l) => l.length > 2 && (!company || !l.startsWith(company))) || "";
    }

    // recurso: a linha a seguir ao título costuma ser a empresa
    if (!company && !card.classList.contains("ljb-hidden")) {
      const lines = (card.innerText || "").split("\n").map((x) => x.trim()).filter(Boolean);
      const i = title ? lines.findIndex((l) => l === title || title.startsWith(l)) : 0;
      for (let j = Math.max(i, 0) + 1; j < lines.length; j++) {
        if (lines[j] !== title && lines[j].length < 120 && !/^(promoted|promovid|with verification|com verifica|visto|viewed)/i.test(lines[j])) {
          company = lines[j].split(/\s+[·•|]\s+/)[0].trim();
          break;
        }
      }
    }

    // guardar em cache (cartões escondidos dão texto pior)
    if (title) card.dataset.ljbTitle = title;
    else title = card.dataset.ljbTitle || "";
    if (company) card.dataset.ljbCompany = company;
    else company = card.dataset.ljbCompany || "";

    return { title, company };
  }

  function reasonFor({ title, company }) {
    for (const c of settings.companies) {
      if (company && containsTerm(company, c)) return "Empresa bloqueada: " + company;
    }
    for (const k of settings.keywords) {
      if (title && containsTerm(title, k)) return "Palavra bloqueada: " + k;
    }
    return "";
  }

  // ---------- botão "bloquear empresa" ----------
  function ensureButton(card, company) {
    let btn = card.querySelector(":scope > .ljb-btn");
    if (!company || !settings.enabled) {
      if (btn) btn.remove();
      return;
    }
    if (!btn) {
      btn = document.createElement("button");
      btn.className = "ljb-btn";
      btn.type = "button";
      btn.textContent = "🚫";
      const stop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      };
      btn.addEventListener("mousedown", stop, true);
      btn.addEventListener("pointerdown", stop, true);
      btn.addEventListener("click", async (e) => {
        stop(e);
        const name = btn.dataset.company;
        if (!name) return;
        const { companies = [] } = await api.storage.local.get("companies");
        if (!companies.some((c) => norm(c) === norm(name))) {
          companies.push(name);
          await api.storage.local.set({ companies });
        }
      }, true);
      card.appendChild(btn);
    }
    if (btn.dataset.company !== company) {
      btn.dataset.company = company;
      btn.title = "Bloquear a empresa “" + company + "”";
    }
  }

  // ---------- aplicar ----------
  let lastCount = -1;

  let lastLog = "";
  function scan() {
    try { scanInner(); } catch (e) { console.error("[Bloqueador] erro:", e); }
  }

  function scanInner() {
    let count = 0;
    let cards = [];
    try { cards = findCards(); } catch (e) { console.error("[Bloqueador] erro a procurar cartões:", e); }
    const log = `[Bloqueador] cartões encontrados: ${cards.length}`;
    if (log !== lastLog) { lastLog = log; console.log(log, cards.slice(0, 3)); }
    for (const card of cards) {
     try {
      card.classList.add("ljb-card");
      const info = extract(card);
      const reason = settings.enabled ? reasonFor(info) : "";
      const hide = !!reason && settings.mode === "hide";
      const dim = !!reason && settings.mode === "dim";
      card.classList.toggle("ljb-hidden", hide);
      card.classList.toggle("ljb-dim", dim);
      if (reason) {
        count++;
        if (card.dataset.ljbReason !== reason) card.dataset.ljbReason = reason;
      } else if (card.dataset.ljbReason) {
        delete card.dataset.ljbReason;
      }
      ensureButton(card, info.company);
     } catch (e) { console.error("[Bloqueador] erro num cartão:", e, card); }
    }
    if (count !== lastCount) {
      lastCount = count;
      try { Promise.resolve(api.runtime.sendMessage({ type: "ljb-count", count })).catch(() => {}); } catch (_) {}
    }
  }

  let timer = null;
  const schedule = () => {
    if (timer) return;
    timer = setTimeout(() => { timer = null; scan(); }, 150);
  };

  async function loadSettings() {
    const s = await api.storage.local.get(null);
    settings = {
      enabled: s.enabled !== false,
      mode: s.mode === "dim" ? "dim" : "hide",
      companies: Array.isArray(s.companies) ? s.companies : [],
      keywords: Array.isArray(s.keywords) ? s.keywords : [],
    };
  }

  api.storage.onChanged.addListener(() => { loadSettings().then(scan, scan); });

  console.log("[Bloqueador] ativo em", location.href);
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  // o LinkedIn muda de página sem recarregar: rever de vez em quando, por segurança
  setInterval(scan, 2000);
  loadSettings()
    .then(() => console.log("[Bloqueador] definições:", settings))
    .catch((e) => console.error("[Bloqueador] erro a ler definições:", e))
    .finally(scan);

  // exposto só para testes
  if (typeof window !== "undefined" && window.__LJB_TEST__) {
    window.__LJB__ = { scan, norm, containsTerm, setSettings: (s) => { settings = { ...settings, ...s }; } };
  }
})();
