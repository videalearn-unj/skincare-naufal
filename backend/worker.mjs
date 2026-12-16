const productNames = {
  som: "Somethinc Gentle Cleanser",
  sun: "Sunscreen SKIN1004",
  hada: "Hada Labo Ultimate Moisturizing Face Wash",
  cer: "Skintific 5X Ceramide Moisture Gel",
  ha: "Toner Hyaluronic Acid Skintific",
  cent: "Madagascar Centella Ampoule SKIN1004",
  nia: "Toner Niacinamide Avoskin",
  vit: "Toner Vitamin C Avoskin",
  combo: "Toner Vitamin C + Niacinamide Avoskin",
  ret: "Glad2Glow Peach Retinol Moisturizer",
  dry: "Keringkan wajah",
  mug: "Skintific Mugwort Clay Stick",
  alaska: "Skintific Alaska Volcano Clay Stick",
  acid: "AHA/BHA Skintific"
};
const labels = {
  oil: { low: "ringan", mid: "sedang", high: "banyak" },
  acne: { none: "tidak ada", few: "1–2", more: "3 atau lebih" },
  irritation: { none: "tidak ada", mild: "ringan", strong: "jelas terasa" }
};
const reasonText = {
  oil: "Pagi tetap ringan. Tambahkan pelembap tipis di pipi hanya jika terasa kering.",
  acne: "Pantau jerawat baru di catatan harian dan hindari menambah beberapa bahan aktif sekaligus.",
  irritation: "Jeda toner aktif, retinol, AHA/BHA, dan masker sampai kulit terasa nyaman.",
  stable: "Kenalkan satu produk baru setiap kali agar kamu mudah memantau reaksi kulit."
};
const noCache = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { ...noCache, "content-type": "application/json; charset=utf-8" }
});

function prepare(body) {
  const values = Object.fromEntries(Object.entries(labels).map(([key, options]) => [
    key, Object.hasOwn(options, body[key]) ? options[body[key]] : "belum diisi"
  ]));
  if (Object.values(values).every((value) => value === "belum diisi")) return null;
  const list = Array.isArray(body.plan)
    ? [...new Set(body.plan.filter((key) => typeof key === "string" && Object.hasOwn(productNames, key)))].slice(0, 6)
    : [];
  const irritated = ["ringan", "jelas terasa"].includes(values.irritation);
  const hasActive = list.some((key) => ["nia","vit","combo","ret","mug","alaska","acid"].includes(key));
  const acidUnknown = list.includes("acid") && body.acid !== "known";
  const wrongMix = list.filter((key) => ["nia","vit","combo","ret","mug","alaska","acid"].includes(key)).length > 1;
  const allowed = irritated || acidUnknown || wrongMix || !list.length ? ["gentle"] : ["scheduled", "gentle"];
  const allowedFocus = irritated ? ["irritation"] : ["oil", "acne", "stable"];
  const avoskin = body.avoskin === "combined" ? ["combo"] : ["nia", "vit"];
  const inventory = ["som","sun","hada","cer","ha","cent","ret","mug","alaska","acid",...avoskin]
    .map((key) => productNames[key]);
  return { values, list, allowed, allowedFocus, hasActive, inventory };
}

function formatAdvice(input, action, focus) {
  const used = input.allowed.includes(action) ? action : "gentle";
  const reason = input.allowedFocus.includes(focus) ? focus : input.allowedFocus[0];
  const ids = used === "gentle" ? ["hada", "cer"] : input.list;
  const routine = ids.map((id) => productNames[id]).join(" → ");
  const heading = used === "gentle" ? "Rutinitas lembut malam ini" : "Ikuti jadwal malam ini";
  const tip = input.values.acne === "3 atau lebih"
    ? "\n\nJika jerawat makin nyeri, dalam, atau meninggalkan bekas, pertimbangkan konsultasi dokter kulit."
    : "";
  return heading + "\n" + routine + "\n\n" + reasonText[reason] + tip;
}

async function hasGeminiAccess(request, env) {
  if (!env.GEMINI_ACCESS_SHA256) return false;
  const token = request.headers.get("x-skincare-access") ?? "";
  if (!/^[a-zA-Z0-9_-]{43}$/.test(token) || !/^[0-9a-f]{64}$/.test(env.GEMINI_ACCESS_SHA256)) return false;
  const data = new TextEncoder().encode(token);
  const encoded = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  const expected = env.GEMINI_ACCESS_SHA256.match(/../g).map((pair) => Number.parseInt(pair, 16));
  let mismatch = 0;
  for (let i = 0; i < encoded.length; i++) mismatch |= encoded[i] ^ expected[i];
  return mismatch === 0;
}

async function suggest(request, env) {
  if (request.method !== "POST") return json({ error: "Gunakan tombol saran Gemini." }, 405);
  if (!env.CLASSAI_API_KEY && !env.GEMINI_API_KEY) {
    return json({ error: "AI belum aktif. Simpan kunci penyedia AI sebagai secret server." }, 503);
  }
  if (!await hasGeminiAccess(request, env)) {
    return json({ error: "Buka link aktivasi AI pribadimu sekali di browser ini. Saran otomatis tetap bisa dipakai." }, 401);
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) return json({ error: "Data kondisi tidak dapat dibaca." }, 415);
  if (Number(request.headers.get("content-length") ?? "0") > 5000) return json({ error: "Data terlalu panjang." }, 413);
  let input;
  try {
    const body = await request.text();
    if (body.length > 5000) return json({ error: "Data terlalu panjang." }, 413);
    input = prepare(JSON.parse(body));
  } catch {
    return json({ error: "Data kondisi tidak dapat dibaca." }, 400);
  }
  if (!input) return json({ error: "Isi setidaknya satu pilihan kondisi kulit." }, 400);
  const prompt = {
    jenis_kulit: "Kombinasi, sensitif, mudah berjerawat",
    kondisi: input.values,
    produk: input.inventory,
    jadwal_malam: input.list.map((id) => productNames[id]),
    ada_bahan_aktif_malam_ini: input.hasActive
  };
  if (env.CLASSAI_API_KEY) return suggestClassAi(input, prompt, env);
  const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(18000),
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text:
          "Pilih saran skincare nonmedis dari pilihan JSON yang diizinkan. Jangan mendiagnosis. Pilih gentle saat kondisi atau toleransi meragukan, terutama jika jerawat baru bertambah dan jadwal memuat produk aktif. Pilih scheduled hanya saat kondisi mendukung rutinitas yang sudah diberikan. Pilih focus yang paling relevan dengan catatan hari ini." }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(prompt) }] }],
        generationConfig: {
          maxOutputTokens: 520,
          responseMimeType: "application/json",
          responseSchema: { type: "OBJECT", properties: {
            action: { type: "STRING", enum: input.allowed },
            focus: { type: "STRING", enum: input.allowedFocus }
          }, required: ["action", "focus"] }
        }
      })
    });
    if (!response.ok) {
      const errors = {
        400: "Gemini menolak konfigurasi saat ini. Periksa API key dan akses model di Google AI Studio.",
        401: "API key Gemini belum bisa digunakan.",
        403: "API key Gemini belum mendapat akses.",
        429: "Kuota Gemini sedang habis atau permintaan terlalu banyak. Coba lagi nanti."
      };
      return json({ error: errors[response.status] ?? "Gemini sedang tidak tersedia." }, 502);
    }
    const output = await response.json();
    const content = output.candidates?.[0]?.content?.parts?.filter((part) => !part.thought)
      .map((part) => part.text ?? "").join("");
    if (!content) return json({ error: "Gemini belum menghasilkan saran. Saran otomatis tetap bisa digunakan." }, 502);
    const model = JSON.parse(content);
    return json({ suggestion: formatAdvice(input, model.action, model.focus), provider: "Gemini" });
  } catch {
    return json({ error: "Gemini belum merespons. Saran otomatis tetap bisa digunakan." }, 502);
  }
}

// Urutan pemakaian; hasil AI selalu disusun ulang mengikuti daftar ini.
const stepOrder = ["som","hada","dry","mug","alaska","acid","nia","vit","combo","ha","cent","ret","cer"];
const calmSteps = ["som","hada","dry","ha","cent","cer"];

// Bahan aktif hanya boleh dipakai bila memang ada di jadwal malam ini dan kulit mendukung.
function allowedSteps(input) {
  return input.allowed.includes("scheduled") ? [...new Set([...calmSteps, ...input.list])] : calmSteps;
}

function buildAdvice(input, reply) {
  const note = typeof reply?.note === "string" ? reply.note.replace(/[*#`]/g, "").trim().slice(0, 700) : "";
  if (!note) return null;
  const options = allowedSteps(input);
  const chosen = Array.isArray(reply.routine) ? reply.routine.filter((id) => options.includes(id)) : [];
  let steps = stepOrder.filter((id) => chosen.includes(id));
  if (steps.includes("som")) steps = steps.filter((id) => id !== "hada");
  if (!steps.length) steps = ["hada", "cer"];
  if (!steps.includes("cer") && !steps.includes("ret")) steps.push("cer");
  const parts = ["Saran untuk malam ini\n" + steps.map((id) => productNames[id]).join(" → "), note];
  if (input.hasActive && !input.allowed.includes("scheduled")) parts.push("Bahan aktif di jadwal malam ini dijeda dulu.");
  if (input.allowedFocus.includes("irritation")) parts.push(reasonText.irritation);
  if (input.values.acne === "3 atau lebih") {
    parts.push("Jika jerawat makin nyeri, dalam, atau meninggalkan bekas, pertimbangkan konsultasi dokter kulit.");
  }
  return parts.join("\n\n");
}

async function suggestClassAi(input, prompt, env) {
  const endpoint = "https://router.classai.id/v1/chat/completions";
  const model = env.CLASSAI_MODEL || "qwen3.7-plus";
  const options = allowedSteps(input);
  const rules = [
    "Kamu asisten rutinitas skincare nonmedis. Tulis dalam Bahasa Indonesia yang santai dan jelas.",
    "Susun rutinitas malam dan catatan yang spesifik untuk tingkat minyak, jerawat, dan iritasi hari ini.",
    "Jangan mendiagnosis. Jangan menyebut obat, produk, atau bahan di luar daftar pilihan.",
    "Pakai paling banyak satu pembersih. Kurangi bahan aktif bila toleransi meragukan.",
    "Balas hanya JSON: {\"routine\": [kode], \"note\": \"2 sampai 4 kalimat berisi alasan dan hal yang dipantau\"}.",
    "Tulis nama produk di note, bukan kodenya. Kode yang boleh dipakai di routine: " +
      options.map((id) => id + " = " + productNames[id]).join("; ") + "."
  ].join(" ");
  const context = { jenis_kulit: prompt.jenis_kulit, kondisi: prompt.kondisi, jadwal_malam: prompt.jadwal_malam };
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(25000),
      headers: { "content-type": "application/json", authorization: "Bearer " + env.CLASSAI_API_KEY },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: rules }, { role: "user", content: JSON.stringify(context) }],
        max_tokens: 1200
      })
    });
    if (!response.ok) {
      const errors = {
        400: "ClassAI menolak konfigurasi permintaan.",
        401: "ClassAI menolak API key. Periksa atau ganti key di Dashboard ClassAI.",
        402: "Saldo kredit atau kuota paket ClassAI belum mencukupi.",
        403: "ClassAI belum memberi akses ke API atau model ini.",
        404: "Model ClassAI yang dipilih tidak tersedia.",
        429: "Batas penggunaan ClassAI tercapai. Coba lagi setelah kuota tersedia."
      };
      return json({ error: errors[response.status] ?? "ClassAI Router sedang tidak tersedia.", upstream_status: response.status }, 502);
    }
    const result = await response.json();
    const content = result.choices?.[0]?.message?.content;
    const match = typeof content === "string" && content.match(/\{[\s\S]*\}/);
    const suggestion = match ? buildAdvice(input, JSON.parse(match[0])) : null;
    if (!suggestion) return json({ error: "ClassAI belum menghasilkan format saran yang bisa dibaca." }, 502);
    return json({ suggestion, provider: "ClassAI Router" });
  } catch {
    return json({ error: "ClassAI belum merespons. Saran otomatis tetap bisa digunakan." }, 502);
  }
}

async function chat(request, env) {
  if (request.method !== "POST") return json({ error: "Gunakan kolom chat." }, 405);
  if (!env.CLASSAI_API_KEY) return json({ error: "Chat AI belum aktif di server." }, 503);
  if (!await hasGeminiAccess(request, env)) return json({ error: "Aktifkan AI dengan link pribadi di browser ini." }, 401);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return json({ error: "Pesan tidak dapat dibaca." }, 415);

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 14000) return json({ error: "Obrolan terlalu panjang. Hapus obrolan lalu coba lagi." }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Pesan tidak dapat dibaca." }, 400);
  }
  const messages = (Array.isArray(body?.messages) ? body.messages : []).slice(-10)
    .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, m.role === "user" ? 500 : 900) }));
  if (messages.at(-1)?.role !== "user") return json({ error: "Tulis pertanyaanmu dulu." }, 400);

  const conditions = Object.entries(labels)
    .map(([key, options]) => key + ": " + (Object.hasOwn(options, body[key]) ? options[body[key]] : "belum diisi"));
  const tonight = (Array.isArray(body.plan) ? body.plan : [])
    .filter((id) => typeof id === "string" && Object.hasOwn(productNames, id)).slice(0, 6);
  const rules = [
    "Kamu teman ngobrol soal skincare untuk Naufal, kulit kombinasi, sensitif, dan mudah berjerawat.",
    "Jawab dalam Bahasa Indonesia yang santai, singkat (maksimal 5 kalimat), tanpa format markdown.",
    "Hanya bahas perawatan kulit; tolak topik lain dengan sopan. Jangan mendiagnosis atau meresepkan obat.",
    "Jangan menyarankan membeli produk di luar daftar.",
    "Aturan jadwal Naufal: hanya satu bahan aktif per malam (retinol, niacinamide, vitamin C, AHA/BHA, atau clay mask). Bila ditanya soal menggabungkan, boleh jelaskan pengetahuan umumnya, tapi sarankan tetap bergantian malam.",
    "Bila kulit perih, sarankan jeda bahan aktif. Bila keluhan berat atau menetap, sarankan dokter kulit.",
    "Produk yang dimiliki: " + Object.values(productNames).join("; ") + ".",
    "Kondisi hari ini: " + conditions.join(", ") + ".",
    "Jadwal malam ini: " + (tonight.map((id) => productNames[id]).join(", ") || "belum ada") + "."
  ].join(" ");

  try {
    const response = await fetch("https://router.classai.id/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(25000),
      headers: { "content-type": "application/json", authorization: "Bearer " + env.CLASSAI_API_KEY },
      body: JSON.stringify({
        model: env.CLASSAI_MODEL || "qwen3.7-plus",
        messages: [{ role: "system", content: rules }, ...messages],
        max_tokens: 1200
      })
    });
    if (!response.ok) {
      const errors = { 401: "ClassAI menolak API key.", 402: "Saldo atau kuota ClassAI belum mencukupi.", 429: "Batas penggunaan ClassAI tercapai. Coba lagi nanti." };
      return json({ error: errors[response.status] ?? "ClassAI Router sedang tidak tersedia." }, 502);
    }
    const content = (await response.json()).choices?.[0]?.message?.content;
    const reply = typeof content === "string" ? content.replace(/\*\*|^#+\s*/gm, "").trim().slice(0, 1500) : "";
    if (!reply) return json({ error: "ClassAI belum menjawab. Coba kirim lagi." }, 502);
    return json({ reply });
  } catch {
    return json({ error: "ClassAI belum merespons. Coba kirim lagi." }, 502);
  }
}

async function handleApi(request, env, handler) {
  const origin = request.headers.get("origin") ?? "";
  const site = request.headers.get("sec-fetch-site");
  const crossOrigin = site === "cross-site" || site === "same-site" ||
    (origin && site !== "same-origin" && origin !== new URL(request.url).origin);
  if (!crossOrigin) return handler(request, env);
  if (!env.PAGES_ORIGIN || origin !== env.PAGES_ORIGIN) return json({ error: "Asal situs tidak diizinkan." }, 403);

  const cors = { "access-control-allow-origin": origin, vary: "Origin" };
  if (request.method === "OPTIONS") {
    if (request.headers.get("access-control-request-method") !== "POST") {
      return json({ error: "Metode tidak diizinkan." }, 405);
    }
    return new Response(null, { status: 204, headers: {
      ...cors,
      "access-control-allow-methods": "POST",
      "access-control-allow-headers": "Content-Type, X-Skincare-Access",
      "access-control-max-age": "3600"
    } });
  }
  if (!request.headers.has("x-skincare-access") || !env.GEMINI_ACCESS_SHA256) {
    const response = json({ error: "Aktifkan AI dengan link pribadi di browser ini." }, 401);
    for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
    return response;
  }
  const response = await handler(request, env);
  for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
  return response;
}

export default {
  async fetch(request, env = {}) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/saran") return handleApi(request, env, suggest);
    if (pathname === "/api/chat") return handleApi(request, env, chat);
    return json({ error: "Halaman tidak ditemukan." }, 404);
  }
};
