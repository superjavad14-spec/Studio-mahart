const REPO = "superjavad14-spec/Studio-mahart";
const FILE_PATH = "data/videos.json";
const ALLOWED_ORIGIN = "https://superjavad14-spec.github.io";
const MAX_BODY = 1_000_000;
const SESSION_SECONDS = 6 * 60 * 60;

function cors(origin) {
  const allowed = origin === ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed ? origin : "null",
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
    "Access-Control-Allow-Headers": "Authorization,Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors(origin), "Cache-Control": "no-store" }
  });
}
function b64url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function fromB64url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function createSession(secret) {
  const payload = b64url(new TextEncoder().encode(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS,
    nonce: crypto.randomUUID()
  })));
  const key = await hmacKey(secret);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
  return payload + "." + b64url(signature);
}
async function verifySession(request, secret) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  try {
    const key = await hmacKey(secret);
    const valid = await crypto.subtle.verify("HMAC", key, fromB64url(parts[1]), new TextEncoder().encode(parts[0]));
    if (!valid) return false;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    return Number.isInteger(payload.exp) && payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}
function encodeBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
function decodeBase64(value) {
  const clean = value.replace(/\s/g, "");
  const binary = atob(clean);
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
async function github(path, token, options = {}) {
  const response = await fetch("https://api.github.com" + path, {
    ...options,
    headers: {
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Studio-Mahart-Admin",
      ...(options.headers || {})
    }
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw }; }
  if (!response.ok) {
    const error = new Error(data.message || "GitHub API request failed");
    error.status = response.status;
    throw error;
  }
  return data;
}
function validateVideos(videos) {
  if (!Array.isArray(videos) || videos.length > 1000) return "ساختار فهرست ویدیوها معتبر نیست.";
  const ids = new Set();
  for (const v of videos) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return "یکی از رکوردهای ویدیو نامعتبر است.";
    if (typeof v.id !== "string" || !v.id || v.id.length > 100 || ids.has(v.id)) return "شناسه ویدیو نامعتبر یا تکراری است.";
    ids.add(v.id);
    if (typeof v.title !== "string" || !v.title.trim() || v.title.length > 150) return "عنوان ویدیو الزامی است و باید حداکثر ۱۵۰ نویسه باشد.";
    if (typeof v.videoUrl !== "string" || !/^https:\/\//i.test(v.videoUrl)) return "پیوند ویدیو باید HTTPS باشد.";
    if (v.thumbnail && !/^https:\/\//i.test(v.thumbnail)) return "پیوند تصویر باید HTTPS باشد.";
    if (!Number.isFinite(Number(v.duration)) || Number(v.duration) < 0) return "مدت ویدیو نامعتبر است.";
    if (v.tags !== undefined && (!Array.isArray(v.tags) || v.tags.some(t => typeof t !== "string"))) return "برچسب‌های ویدیو نامعتبرند.";
  }
  return null;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      if (origin !== ALLOWED_ORIGIN) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "Origin not allowed" }, 403, origin);
    if (url.pathname === "/health" && request.method === "GET") return json({ ok: true, service: "studio-mahart-api" }, 200, origin);

    if (url.pathname === "/api/login" && request.method === "POST") {
      if (!env.PANEL_PASSWORD || !env.SESSION_SECRET) return json({ error: "تنظیمات ورود روی سرور کامل نشده است." }, 503, origin);
      let body;
      try { body = await request.json(); } catch { return json({ error: "درخواست نامعتبر است." }, 400, origin); }
      const password = typeof body.password === "string" ? body.password : "";
      const [providedHash, expectedHash] = await Promise.all([
        crypto.subtle.digest("SHA-256", new TextEncoder().encode(password)),
        crypto.subtle.digest("SHA-256", new TextEncoder().encode(env.PANEL_PASSWORD))
      ]);
      if (!crypto.subtle.timingSafeEqual(providedHash, expectedHash)) {
        return json({ error: "رمز عبور نادرست است." }, 401, origin);
      }
      return json({ token: await createSession(env.SESSION_SECRET), expiresIn: SESSION_SECONDS }, 200, origin);
    }

    if (url.pathname === "/api/videos" && (request.method === "GET" || request.method === "PUT")) {
      if (!env.SESSION_SECRET || !env.GH_TOKEN) return json({ error: "تنظیمات اتصال GitHub کامل نشده است." }, 503, origin);
      if (!(await verifySession(request, env.SESSION_SECRET))) return json({ error: "نشست معتبر نیست؛ دوباره وارد شو." }, 401, origin);
      try {
        const apiPath = "/repos/" + REPO + "/contents/" + FILE_PATH;
        if (request.method === "GET") {
          const file = await github(apiPath + "?ref=main", env.GH_TOKEN);
          const data = JSON.parse(decodeBase64(file.content || ""));
          if (!data || !Array.isArray(data.videos)) throw new Error("ساختار videos.json نامعتبر است.");
          return json({ videos: data.videos }, 200, origin);
        }
        const length = Number(request.headers.get("Content-Length") || 0);
        if (length > MAX_BODY) return json({ error: "حجم درخواست بیش از حد مجاز است." }, 413, origin);
        let body;
        try { body = await request.json(); } catch { return json({ error: "JSON ارسالی معتبر نیست." }, 400, origin); }
        const issue = validateVideos(body.videos);
        if (issue) return json({ error: issue }, 400, origin);
        const current = await github(apiPath + "?ref=main", env.GH_TOKEN);
        const content = JSON.stringify({ videos: body.videos }, null, 2) + "\n";
        const updated = await github(apiPath, env.GH_TOKEN, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: "Manage videos from Studio Mahart admin panel",
            content: encodeBase64(content),
            sha: current.sha,
            branch: "main"
          })
        });
        return json({ ok: true, commit: updated.commit && updated.commit.sha }, 200, origin);
      } catch (error) {
        console.error(JSON.stringify({ message: "GitHub operation failed", status: error.status || 500, detail: error.message }));
        const status = error.status === 409 || error.status === 422 ? 409 : 502;
        return json({ error: status === 409 ? "مخزن هم‌زمان تغییر کرده است؛ فهرست را تازه‌سازی و دوباره تلاش کن." : "ارتباط با GitHub ناموفق بود. تنظیم توکن و دسترسی مخزن را بررسی کن." }, status, origin);
      }
    }
    return json({ error: "Not found" }, 404, origin);
  }
};