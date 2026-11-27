// ================= Contador no ícone =================
browser.runtime.onMessage.addListener((msg, sender) => {
  if (!msg) return;
  if (msg.type === "ljb-count" && sender.tab) {
    const tabId = sender.tab.id;
    browser.browserAction.setBadgeText({ text: msg.count > 0 ? String(msg.count) : "", tabId });
    browser.browserAction.setBadgeBackgroundColor({ color: "#d93025", tabId });
    return;
  }
  if (msg.type === "tl-lookup" && msg.company) {
    return lookup(String(msg.company)).catch((e) => {
      console.warn("[Bloqueador] Teamlyzer falhou para", msg.company, e);
      return { error: true };
    });
  }
});

const key = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const merge = (a, b) => {
  const out = [...a];
  for (const v of b) {
    const t = String(v || "").trim();
    if (t && !out.some((x) => key(x) === key(t))) out.push(t);
  }
  return out;
};

// ================= Arranque: juntar lista.json =================
async function init() {
  const cur = await browser.storage.local.get(["enabled", "mode", "companies", "keywords", "teamlyzer"]);
  let file = { empresas: [], palavras: [] };
  try {
    file = await (await fetch(browser.runtime.getURL("lista.json"))).json();
  } catch (e) {
    console.warn("[Bloqueador] não consegui ler lista.json:", e);
  }
  await browser.storage.local.set({
    enabled: cur.enabled !== false,
    mode: cur.mode === "dim" ? "dim" : "hide",
    teamlyzer: cur.teamlyzer !== false,
    companies: merge(Array.isArray(cur.companies) ? cur.companies : [], file.empresas || []),
    keywords: merge(Array.isArray(cur.keywords) ? cur.keywords : [], file.palavras || []),
  });
}
init();

// ================= Teamlyzer =================
const TL = "https://pt.teamlyzer.com";
const DAY = 24 * 60 * 60 * 1000;
const inflight = new Map();

// no máximo 2 pedidos ao mesmo tempo, para não sobrecarregar o site
let active = 0;
const queue = [];
function limited(fn) {
  return new Promise((resolve, reject) => {
    queue.push({ fn, resolve, reject });
    pump();
  });
}
function pump() {
  while (active < 2 && queue.length) {
    const { fn, resolve, reject } = queue.shift();
    active++;
    fn().then(resolve, reject).finally(() => { active--; pump(); });
  }
}

const STOP = new Set(["lda", "sa", "ltd", "limited", "inc", "gmbh", "llc", "plc", "unipessoal", "portugal", "group", "grupo", "the", "de", "da", "do", "das", "dos", "em", "and", "e"]);
const tokens = (s) => key(s).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((w) => w && !STOP.has(w));
const cleaned = (s) => tokens(s).join(" ");

// escolher o resultado da pesquisa que corresponde mesmo à empresa
function pick(query, results) {
  const q = tokens(query);
  let best = null;
  let bestScore = 0;
  for (const r of results) {
    const n = tokens(r.name + " " + String(r.slug || "").replace(/-/g, " "));
    let score = q.length ? q.filter((w) => n.includes(w)).length / q.length : 0;
    if (key(r.name) === key(query)) score += 1;
    if (score > bestScore) { best = r; bestScore = score; }
  }
  return bestScore >= 0.5 ? best : null;
}

async function fetchData(company) {
  const terms = [company.trim(), cleaned(company)].filter((v, i, a) => v && v.length >= 2 && a.indexOf(v) === i);
  let match = null;
  for (const t of terms) {
    const r = await fetch(TL + "/users/autocomplete_company/v2/" + encodeURIComponent(t.slice(0, 60)), { credentials: "omit" });
    if (!r.ok) throw new Error("pesquisa HTTP " + r.status);
    const j = await r.json();
    match = pick(company, j.results || []);
    if (match) break;
  }
  if (!match) return { found: false };

  const out = {
    found: true,
    name: match.name,
    url: TL + "/companies/" + match.slug,
    rating: Number(match.rating) || 0,
    salaries: Number(match.salaries) || 0,
    reviewsJob: Number(match.reviews_job) || 0,
    salary: null,
    trend: null,
    industry: null,
  };

  const r = await fetch(out.url, { credentials: "omit" });
  if (!r.ok) throw new Error("página HTTP " + r.status);
  const doc = new DOMParser().parseFromString(await r.text(), "text/html");
  // contadores tal como aparecem na página: "Salário (N)" e "Emprego (N)"
  const countFrom = (re) => {
    const a = [...doc.querySelectorAll("a")].find((x) => re.test(x.getAttribute("href") || "") && /\(\s*\d+\s*\)/.test(x.textContent));
    return a ? Number(a.textContent.match(/\(\s*(\d+)\s*\)/)[1]) : null;
  };
  const sal = countFrom(/\/salary-reviews\/?$/);
  const work = countFrom(/\/work-reviews\/?$/);
  if (sal !== null) out.salaries = sal;
  if (work !== null) out.reviewsJob = work;

  const icon = doc.querySelector(".mini-box .fa-eur");
  if (icon) {
    const box = icon.closest(".mini-box");
    const big = box.querySelector(".size-h2");
    const txt = big ? big.textContent.replace(/\s+/g, " ").trim() : "";
    const range = /[\d.,]+\s*€\s*-\s*[\d.,]+\s*€/;
    out.salary = (txt.match(range) || [null])[0];
    if (big && big.querySelector(".fa-long-arrow-up")) out.trend = "up";
    if (big && big.querySelector(".fa-long-arrow-down")) out.trend = "down";
    // a média da indústria está no <small> que fala de "indústria" (há outro <small> com "Ainda sem dados")
    const small = [...box.querySelectorAll("small")].find((x) => /ind[uú]stria/i.test(x.textContent)) || box.querySelector(".text-muted");
    out.industry = small ? (small.textContent.replace(/\s+/g, " ").match(range) || [null])[0] : null;
  }
  return out;
}

// cache: 7 dias para empresas encontradas, 1 dia para não encontradas
async function lookup(company) {
  const k = "tl3:" + key(company); // tl3: contadores lidos da página
  const cached = (await browser.storage.local.get(k))[k];
  if (cached && Date.now() - cached.t < (cached.data.found ? 7 * DAY : DAY)) return cached.data;
  if (inflight.has(k)) return inflight.get(k);
  const p = limited(() => fetchData(company))
    .then(async (data) => {
      await browser.storage.local.set({ [k]: { t: Date.now(), data } });
      return data;
    })
    .finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}

// ================= Cópia de segurança automática =================
// Sempre que a lista muda, guarda Transferências/Bloqueador LinkedIn/lista.json
// (substitui a cópia anterior). Só grava se o conteúdo mudou mesmo.
let backupTimer = null;

browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (!("companies" in changes) && !("keywords" in changes) && !("autoBackup" in changes)) return;
  clearTimeout(backupTimer);
  backupTimer = setTimeout(backup, 1500); // junta várias alterações seguidas numa só cópia
});

async function backup() {
  const s = await browser.storage.local.get(["companies", "keywords", "autoBackup", "backupSig"]);
  if (s.autoBackup === false) return;
  const json = JSON.stringify({ empresas: s.companies || [], palavras: s.keywords || [] }, null, 2) + "\n";
  if (json === s.backupSig) return; // nada de novo
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  try {
    const id = await browser.downloads.download({
      url,
      filename: "Bloqueador LinkedIn/lista.json",
      conflictAction: "overwrite",
      saveAs: false,
    });
    const done = (delta) => {
      if (delta.id !== id || !delta.state || delta.state.current === "in_progress") return;
      browser.downloads.onChanged.removeListener(done);
      URL.revokeObjectURL(url);
      if (delta.state.current === "complete") {
        browser.storage.local.set({ backupSig: json, backupAt: Date.now() });
        browser.downloads.erase({ id }).catch(() => {}); // tira da lista de transferências (o ficheiro fica)
      }
    };
    browser.downloads.onChanged.addListener(done);
  } catch (e) {
    URL.revokeObjectURL(url);
    console.warn("[Bloqueador] cópia de segurança falhou:", e);
  }
}
