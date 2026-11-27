// Atualiza o contador no ícone da extensão, por separador.
browser.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== "ljb-count" || !sender.tab) return;
  const tabId = sender.tab.id;
  const text = msg.count > 0 ? String(msg.count) : "";
  browser.browserAction.setBadgeText({ text, tabId });
  browser.browserAction.setBadgeBackgroundColor({ color: "#d93025", tabId });
});

const key = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const merge = (a, b) => {
  const out = [...a];
  for (const v of b) {
    const t = String(v || "").trim();
    if (t && !out.some((x) => key(x) === key(t))) out.push(t);
  }
  return out;
};

// Sempre que a extensão arranca: junta a lista guardada no ficheiro lista.json
// com a que está na memória do Firefox (nada é apagado, só acrescentado).
async function init() {
  const cur = await browser.storage.local.get(null);
  let file = { empresas: [], palavras: [] };
  try {
    const res = await fetch(browser.runtime.getURL("lista.json"));
    file = await res.json();
  } catch (e) {
    console.warn("[Bloqueador] não consegui ler lista.json:", e);
  }
  await browser.storage.local.set({
    enabled: cur.enabled !== false,
    mode: cur.mode === "dim" ? "dim" : "hide",
    companies: merge(Array.isArray(cur.companies) ? cur.companies : [], file.empresas || []),
    keywords: merge(Array.isArray(cur.keywords) ? cur.keywords : [], file.palavras || []),
  });
}

init();
