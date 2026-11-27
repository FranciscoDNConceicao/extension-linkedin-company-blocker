const api = typeof browser !== "undefined" ? browser : chrome;
const $ = (id) => document.getElementById(id);
const key = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

async function get() {
  const s = await api.storage.local.get(["enabled", "mode", "teamlyzer", "companies", "keywords"]);
  return {
    enabled: s.enabled !== false,
    mode: s.mode === "dim" ? "dim" : "hide",
    teamlyzer: s.teamlyzer !== false,
    companies: Array.isArray(s.companies) ? s.companies : [],
    keywords: Array.isArray(s.keywords) ? s.keywords : [],
  };
}

function addUnique(list, values) {
  for (const v of values) {
    const t = v.trim();
    if (t && !list.some((x) => key(x) === key(t))) list.push(t);
  }
  return list;
}

function renderList(name, items) {
  const ul = $(name);
  ul.textContent = "";
  $(name + "-count").textContent = items.length ? `(${items.length})` : "";
  if (!items.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "Nada bloqueado ainda.";
    ul.appendChild(li);
    return;
  }
  [...items].sort((a, b) => a.localeCompare(b, "pt")).forEach((item) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = item;
    const rm = document.createElement("button");
    rm.type = "button";
    rm.textContent = "×";
    rm.title = "Remover";
    rm.addEventListener("click", async () => {
      const s = await get();
      await api.storage.local.set({ [name]: s[name].filter((x) => x !== item) });
    });
    li.append(span, rm);
    ul.appendChild(li);
  });
}

async function render() {
  const s = await get();
  const b = await api.storage.local.get(["autoBackup", "backupAt"]);
  if ($("autoBackup")) $("autoBackup").checked = b.autoBackup !== false;
  if ($("backup-info")) $("backup-info").textContent = b.backupAt
    ? "Última cópia: " + new Date(b.backupAt).toLocaleString("pt-PT") + " em Transferências\\Bloqueador LinkedIn\\lista.json"
    : "Ainda não foi feita nenhuma cópia.";
  $("enabled").checked = s.enabled;
  $("mode").value = s.mode;
  if ($("teamlyzer")) $("teamlyzer").checked = s.teamlyzer;
  renderList("companies", s.companies);
  renderList("keywords", s.keywords);
}

$("enabled").addEventListener("change", (e) => api.storage.local.set({ enabled: e.target.checked }));
if ($("teamlyzer")) $("teamlyzer").addEventListener("change", (e) => api.storage.local.set({ teamlyzer: e.target.checked }));
if ($("autoBackup")) $("autoBackup").addEventListener("change", (e) => api.storage.local.set({ autoBackup: e.target.checked }));
$("mode").addEventListener("change", (e) => api.storage.local.set({ mode: e.target.value }));

document.querySelectorAll("form.add").forEach((form) => {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = form.querySelector("input");
    const name = form.dataset.list;
    // permite várias de uma vez, separadas por vírgula
    const values = input.value.split(",");
    const s = await get();
    await api.storage.local.set({ [name]: addUnique(s[name], values) });
    input.value = "";
    input.focus();
  });
});

$("export").addEventListener("click", async () => {
  const s = await get();
  $("bulk").value = [...s.companies, ...s.keywords.map((k) => "#" + k)].join("\n");
  $("bulk").select();
});

$("import").addEventListener("click", async () => {
  const lines = $("bulk").value.split("\n").map((l) => l.trim()).filter(Boolean);
  const s = await get();
  const companies = addUnique(s.companies, lines.filter((l) => !l.startsWith("#")));
  const keywords = addUnique(s.keywords, lines.filter((l) => l.startsWith("#")).map((l) => l.slice(1)));
  await api.storage.local.set({ companies, keywords });
  $("bulk").value = "";
});

$("copy-json").addEventListener("click", async () => {
  const s = await get();
  const json = JSON.stringify({ empresas: s.companies, palavras: s.keywords }, null, 2) + "\n";
  try {
    await navigator.clipboard.writeText(json);
    $("copy-ok").textContent = "Copiado ✓";
  } catch (_) {
    $("bulk").value = json;
    $("bulk").closest("details").open = true;
    $("bulk").select();
    $("copy-ok").textContent = "Copia o texto em baixo (Ctrl+C)";
  }
  setTimeout(() => ($("copy-ok").textContent = ""), 3000);
});

api.storage.onChanged.addListener((changes) => {
  if (Object.keys(changes).some((k) => !/^tl\d*:/.test(k))) render();
});
render();
