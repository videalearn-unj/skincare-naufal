"use strict";

const $ = (id) => document.getElementById(id);
const storeKey = "skincare-naufal-v1";
let geminiAccess = readGeminiAccess();
const aiEndpoint = window.SKINC_TRACKER?.aiEndpoint ?? "";
const dayMs = 86400000;
const zone = "Asia/Jakarta";
const formatter = new Intl.DateTimeFormat("id-ID", {
  weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
});
const short = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const todayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"
});
const weekdays = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const choices = {
  oil: ["Minyak", { low: "Ringan", mid: "Sedang", high: "Banyak" }],
  acne: ["Jerawat baru", { none: "Tidak ada", few: "1–2", more: "3 atau lebih" }],
  irritation: ["Perih atau kemerahan", { none: "Tidak ada", mild: "Ringan", strong: "Jelas terasa" }]
};
const step = (id, name, detail = "") => ({ id, name, detail });
const p = {
  som: step("som", "Somethinc Gentle Cleanser", "Cuci muka, lalu bilas."),
  sun: step("sun", "Sunscreen SKIN1004", "Langkah terakhir di pagi hari."),
  hada: step("hada", "Hada Labo Ultimate Moisturizing Face Wash"),
  cer: step("cer", "Skintific 5X Ceramide Moisture Gel"),
  ha: step("ha", "Toner Hyaluronic Acid Skintific"),
  cent: step("cent", "Madagascar Centella Ampoule SKIN1004"),
  nia: step("nia", "Toner Niacinamide Avoskin"),
  vit: step("vit", "Toner Vitamin C Avoskin"),
  combo: step("combo", "Toner Vitamin C + Niacinamide Avoskin"),
  ret: step("ret", "Glad2Glow Peach Retinol Moisturizer", "Oleskan sebesar kacang polong. Ini pelembap malamnya."),
  dry: step("dry", "Keringkan wajah"),
  mug: step("mug", "Skintific Mugwort Clay Stick", "Ikuti durasi di kemasan, lalu bilas."),
  alaska: step("alaska", "Skintific Alaska Volcano Clay Stick", "Ikuti durasi di kemasan, lalu bilas."),
  acid: step("acid", "AHA/BHA Skintific", "Pakai dan bilas sesuai petunjuk varian di kemasan.")
};
const basic = [p.hada, p.cer];
const hydrate = [p.hada, p.ha, p.cent, p.cer];
const morning = [p.som, p.sun];
const defaultData = () => ({ days: {}, settings: { avoskin: "separate", acid: "unknown" } });
let unavailable = false;
let memory = defaultData();
let data = readData();
let date = today();
const savedAi = new Map();

function readGeminiAccess() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const candidate = fragment.get("gemini");
  const active = candidate && /^[a-zA-Z0-9_-]{43}$/.test(candidate) ? candidate : "";
  if (candidate !== null) {
    fragment.delete("gemini");
    history.replaceState(null, "", location.pathname + location.search + (fragment.size ? "#" + fragment.toString() : ""));
  }
  try {
    if (active) localStorage.setItem("skincare-gemini-access", active);
    const saved = localStorage.getItem("skincare-gemini-access") ?? "";
    return /^[a-zA-Z0-9_-]{43}$/.test(saved) ? saved : "";
  } catch {
    return active;
  }
}

function readData() {
  try {
    const stored = localStorage.getItem(storeKey);
    const parsed = stored ? JSON.parse(stored) : null;
    if (parsed && typeof parsed.days === "object" && parsed.days) {
      return { days: parsed.days, settings: { ...defaultData().settings, ...parsed.settings } };
    }
    return stored ? memory : defaultData();
  } catch {
    unavailable = true;
    return memory;
  }
}

function persist(next) {
  data = next;
  memory = next;
  try {
    localStorage.setItem(storeKey, JSON.stringify(data));
    unavailable = false;
  } catch {
    unavailable = true;
  }
  $("save-status").textContent = unavailable
    ? "Browser memblokir penyimpanan. Catatan ini hanya bertahan selama halaman terbuka."
    : "Tersimpan di browser ini.";
}

function today() {
  const entries = todayFormat.formatToParts(new Date()).filter(({ type }) => type !== "literal");
  const parts = Object.fromEntries(entries.map(({ type, value }) => [type, value]));
  return [parts.year, parts.month, parts.day].join("-");
}
const asDate = (iso) => new Date(iso + "T00:00:00Z");
const asISO = (d) => d.toISOString().slice(0, 10);
const addDays = (iso, days) => asISO(new Date(+asDate(iso) + days * dayMs));
const dayIndex = (iso) => (asDate(iso).getUTCDay() + 6) % 7;
const monday = (iso) => addDays(iso, -dayIndex(iso));
const formatDate = (iso) => formatter.format(asDate(iso));
const dayData = (iso = date) => data.days[iso] ?? {};
const mod = (n, base) => ((n % base) + base) % base;

function changeDay(values) {
  const next = readData();
  next.days[date] = { ...next.days[date], ...values };
  persist(next);
}

function Thursday(iso) {
  const weeks = Math.round((+asDate(monday(iso)) - +asDate("2026-12-14")) / (7 * dayMs));
  switch (mod(weeks, 3)) {
    case 0: return { steps: [p.hada, p.mug, p.cer], note: "Giliran 1 dari 3 · Mugwort." };
    case 1: return { steps: [p.hada, p.alaska, p.cer], note: "Giliran 2 dari 3 · Alaska." };
    default:
      if (data.settings.acid === "known") return { steps: [p.hada, p.acid, p.cer], note: "Giliran 3 dari 3 · AHA/BHA. Ikuti label produk." };
      return { steps: hydrate, note: "Giliran 3 dari 3 · hidrasi dulu selama variannya belum jelas atau kamu memakai peeling 12%." };
  }
}

function plan(iso = date) {
  const skin = dayData(iso);
  if (skin.irritation === "mild" || skin.irritation === "strong") {
    return { steps: basic, note: "Rutinitas lembut karena kamu mencatat perih atau kemerahan. Jeda produk aktif sampai kulit nyaman." };
  }
  const combined = data.settings.avoskin === "combined";
  switch (dayIndex(iso)) {
    case 0: return { steps: [p.hada, p.dry, p.ret], note: "Retinol sekali seminggu sebagai jadwal awal saat kulit nyaman." };
    case 2: return { steps: [p.hada, combined ? p.combo : p.nia, p.cent, p.cer], note: "" };
    case 3: return Thursday(iso);
    case 5: return { steps: combined ? hydrate : [p.hada, p.vit, p.cent, p.cer], note: "" };
    default: return { steps: hydrate, note: "" };
  }
}

function element(tag, value = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function hasEntry(d) {
  return Boolean(d.oil || d.acne || d.irritation || d.note?.trim());
}

function renderCalendar(focus = false) {
  const start = monday(date);
  $("week-label").textContent = short.format(asDate(start)) + " – " + short.format(asDate(addDays(start, 6)));
  $("hero-date").textContent = formatDate(today());
  $("selected-date").textContent = formatDate(date);
  $("form-date").textContent = formatDate(date);
  const buttons = [];
  for (let i = 0; i < 7; i++) {
    const iso = addDays(start, i);
    const entry = dayData(iso);
    const logged = hasEntry(entry) || Object.values(entry.checks ?? {}).some(Boolean);
    const button = element("button", "", "day" + (iso === date ? " selected" : "") + (iso === today() ? " today" : "") + (logged ? " logged" : ""));
    button.type = "button";
    button.dataset.date = iso;
    button.setAttribute("aria-label", formatDate(iso) + (logged ? ", ada catatan" : ""));
    button.setAttribute("aria-pressed", String(iso === date));
    if (iso === today()) button.setAttribute("aria-current", "date");
    button.append(element("span", weekdays[i]), element("strong", String(asDate(iso).getUTCDate())), element("span", "", "day-dot"));
    button.addEventListener("click", () => setDate(iso, true));
    buttons.push(button);
  }
  $("day-buttons").replaceChildren(...buttons);
  if (focus) $("day-buttons").querySelector(".selected").focus();
}

function renderRoutine() {
  const night = plan();
  const checks = dayData().checks ?? {};
  const all = [...morning, ...night.steps];
  const completed = all.filter(({ id }) => checks[id]).length;
  $("progress").textContent = completed + " / " + all.length + " selesai";
  $("morning-note").textContent = "Jika pipi terasa kering, oles tipis 5X Ceramide di area itu sebelum sunscreen.";
  $("night-note").textContent = night.note;
  for (const [target, steps] of [["morning", morning], ["night", night.steps]]) {
    $(target).replaceChildren(...steps.map(({ id, name, detail }) => {
      const label = element("label", "", "task");
      const box = element("input");
      box.type = "checkbox";
      box.checked = Boolean(checks[id]);
      box.dataset.step = id;
      const description = element("span");
      description.append(element("strong", name));
      if (detail) description.append(element("small", detail));
      label.append(box, description);
      box.addEventListener("change", () => {
        const next = readData();
        next.days[date] = { ...next.days[date], checks: { ...next.days[date]?.checks, [id]: box.checked } };
        persist(next);
        renderCalendar();
        $("progress").textContent = all.filter(({ id: key }) => data.days[date]?.checks?.[key]).length + " / " + all.length + " selesai";
      });
      return label;
    }));
  }
}

function advice() {
  const d = dayData();
  if (!d.irritation && !d.oil && !d.acne) {
    return ["Mulai dengan mencatat kondisi kulit.", "Pilih tingkat minyak, jumlah jerawat baru, atau rasa perih untuk menyesuaikan saran."];
  }
  if (d.irritation === "strong" || d.irritation === "mild") {
    return ["Pilih rutinitas lembut malam ini.", "Gunakan Hada Labo dan 5X Ceramide jika terasa nyaman. Jeda toner aktif, retinol, peeling, dan masker sampai perih atau kemerahan mereda."];
  }
  if (d.acne === "more") {
    return ["Ikuti jadwal tanpa menambah bahan aktif.", "Catat jerawat baru dan lihat perubahannya beberapa hari. Jika jerawat terasa dalam, nyeri, atau meninggalkan bekas, pertimbangkan konsultasi dokter kulit."];
  }
  if (d.oil === "high") {
    return ["Pertahankan pagi yang ringan.", "Gunakan Somethinc Gentle dan sunscreen SKIN1004. Gunakan 5X Ceramide tipis pada pipi yang terasa ketarik, lalu ikuti jadwal malam."];
  }
  return ["Ikuti rutinitas yang terjadwal.", "Jika salah satu produk masih baru, kenalkan satu setiap kali dan catat reaksi kulitmu."];
}

function renderAdvice() {
  const [heading, detail] = advice();
  $("advice-content").replaceChildren(element("p", heading, "advice-main"), element("p", detail));
  $("gemini-result").textContent = savedAi.get(date) ?? "";
}

function renderForm() {
  const entry = dayData();
  const fields = Object.entries(choices).map(([name, [labelText, values]]) => {
    const field = element("fieldset", "", "field");
    field.append(element("legend", labelText));
    const options = element("div", "", "options");
    for (const [value, text] of Object.entries(values)) {
      const label = element("label", "", "choice");
      const input = element("input");
      input.type = "radio";
      input.name = name;
      input.value = value;
      input.checked = entry[name] === value;
      input.addEventListener("change", () => {
        changeDay({ [name]: value });
        savedAi.delete(date);
        renderRoutine();
        renderCalendar();
        renderAdvice();
        renderHistory();
      });
      label.append(input, element("span", text));
      options.append(label);
    }
    field.append(options);
    return field;
  });
  $("condition-fields").replaceChildren(...fields);
  $("skin-note").value = entry.note ?? "";
  $("save-status").textContent = unavailable ? "Browser memblokir penyimpanan." : hasEntry(entry) ? "Tersimpan di browser ini." : "";
}

function renderHistory() {
  const entries = Object.entries(data.days).filter(([, entry]) => hasEntry(entry)).sort(([a], [b]) => b.localeCompare(a));
  const list = $("history-list");
  list.replaceChildren();
  if (!entries.length) {
    list.append(element("p", "Catatan harianmu akan muncul di sini."));
    return;
  }
  const scrollToForm = () => $("kondisi").scrollIntoView({ block: "start" });
  for (const [iso, entry] of entries.slice(0, 21)) {
    const btn = element("button", "", "history-entry");
    btn.type = "button";
    const tags = Object.entries(choices).filter(([key, [, values]]) => values[entry[key]])
      .map(([key, [label, values]]) => label + ": " + values[entry[key]]);
    btn.append(element("strong", formatDate(iso)), element("span", tags.join(" · ") || "Ada catatan"));
    btn.addEventListener("click", () => { setDate(iso); scrollToForm(); });
    list.append(btn);
  }
}

function productList() {
  const avoskin = data.settings.avoskin === "combined" ? [[p.combo, "Toner mingguan"]] : [[p.nia, "Toner Rabu"], [p.vit, "Toner Sabtu"]];
  return [[p.som, "Pembersih pagi"], [p.hada, "Pembersih malam"], [p.sun, "Perlindungan pagi"],
    [p.ha, "Toner hidrasi"], [p.cent, "Ampoule malam"], [p.cer, "Pelembap dasar"],
    [p.ret, "Pelembap retinol Senin"], ...avoskin, [p.mug, "Masker giliran Kamis"],
    [p.alaska, "Masker giliran Kamis"], [p.acid, "Eksfoliasi giliran Kamis"]];
}

function renderProducts() {
  $("avoskin-setting").value = data.settings.avoskin;
  $("acid-setting").value = data.settings.acid;
  $("inventory").replaceChildren(...productList().map(([product, role]) => {
    const li = element("li");
    li.append(element("strong", product.name), element("span", role));
    return li;
  }));
}

function setDate(iso, focus = false) {
  date = iso;
  $("copy-status").textContent = copyInfo;
  $("copy-fallback").hidden = true;
  renderCalendar(focus);
  renderRoutine();
  renderForm();
  renderAdvice();
}

const copyInfo = "Ringkasan berisi pilihan kondisi dan daftar produk. Catatan bebas tetap di sini.";
const summary = () => {
  const d = dayData();
  return Object.entries(choices).map(([key, [label, values]]) => label + ": " + (values[d[key]] ?? "belum diisi")).join("\n");
};

$("prev-week").addEventListener("click", () => setDate(addDays(date, -7)));
$("next-week").addEventListener("click", () => setDate(addDays(date, 7)));
$("today-button").addEventListener("click", () => setDate(today()));
$("skin-form").addEventListener("submit", (event) => event.preventDefault());
$("skin-note").addEventListener("input", () => {
  changeDay({ note: $("skin-note").value });
  renderCalendar();
  renderHistory();
});
for (const [key, id] of [["avoskin", "avoskin-setting"], ["acid", "acid-setting"]]) {
  $(id).addEventListener("change", () => {
    const next = readData();
    next.settings[key] = $(id).value;
    persist(next);
    savedAi.clear();
    renderProducts();
    renderRoutine();
    renderAdvice();
  });
}
$("copy-summary").addEventListener("click", async () => {
  const prompt = [
    "Tinjau skincare saya hari ini dalam bahasa Indonesia. Saya punya kulit kombinasi, sensitif dan mudah berjerawat.",
    summary(), "Produk: " + productList().map(([p]) => p.name).join("; ") + ".",
    "Jadwal malam: " + plan().steps.map((p) => p.name).join(" → ") + ".",
    "Berikan saran singkat dari produk yang ada. Jangan mendiagnosis atau menggabungkan retinol dan eksfolian dalam satu malam. Bila kulit perih atau merah, utamakan rutinitas lembut."
  ].join("\n");
  try {
    await navigator.clipboard.writeText(prompt);
    $("copy-status").textContent = "Ringkasan disalin. Tempelkan di ChatGPT jika kamu ingin meminta saran AI.";
  } catch {
    $("copy-fallback").hidden = false;
    $("copy-fallback").value = prompt;
    $("copy-fallback").select();
    $("copy-status").textContent = "Salin teks ringkasan di bawah.";
  }
});

$("ask-gemini").addEventListener("click", async () => {
  const selected = date;
  const d = dayData();
  if (!d.oil && !d.acne && !d.irritation) {
    $("gemini-result").textContent = "Isi setidaknya satu pilihan kondisi kulit dulu.";
    return;
  }
  if (!geminiAccess) {
    $("ai-activation").open = true;
    $("activation-link").focus();
    $("gemini-result").textContent = "Tempel link aktivasi pribadimu dulu.";
    return;
  }
  if (!aiEndpoint.startsWith("https://")) {
    $("gemini-result").textContent = "Alamat server AI belum diatur.";
    return;
  }
  const btn = $("ask-gemini");
  btn.disabled = true;
  $("gemini-result").textContent = "Meminta saran AI…";
  try {
    const response = await fetch(aiEndpoint, {
      method: "POST", headers: { "content-type": "application/json", ...(geminiAccess ? { "x-skincare-access": geminiAccess } : {}) },
      body: JSON.stringify({
        oil: d.oil, acne: d.acne, irritation: d.irritation,
        avoskin: data.settings.avoskin, acid: data.settings.acid,
        plan: plan().steps.map(({ id }) => id)
      })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "AI belum bisa merespons.");
    const answer = result.suggestion + (result.provider ? "\n\nPenyedia: " + result.provider : "");
    savedAi.set(selected, answer);
    if (date === selected) $("gemini-result").textContent = answer;
  } catch (error) {
    if (date === selected) $("gemini-result").textContent = error.message || "Saran AI sedang tidak tersedia.";
  } finally {
    btn.disabled = false;
  }
});

$("activation-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const value = $("activation-link").value.trim();
  let token = value;
  try {
    const link = new URL(value);
    token = new URLSearchParams(link.hash.slice(1)).get("gemini") ?? "";
  } catch {}
  if (!/^[a-zA-Z0-9_-]{43}$/.test(token)) {
    $("activation-status").textContent = "Tempel link aktivasi pribadi, bukan API key penyedia.";
    return;
  }
  geminiAccess = token;
  savedAi.clear();
  $("activation-link").value = "";
  try {
    localStorage.setItem("skincare-gemini-access", token);
    $("activation-status").textContent = "Aktivasi tersimpan di browser ini.";
  } catch {
    $("activation-status").textContent = "Aktivasi berlaku selama halaman ini terbuka.";
  }
  $("gemini-result").textContent = "Isi kondisi kulit lalu tekan Minta saran AI.";
});

window.addEventListener("storage", (event) => {
  if (event.key !== storeKey) return;
  data = readData();
  setDate(date);
  renderHistory();
  renderProducts();
});

setDate(date);
renderHistory();
renderProducts();
