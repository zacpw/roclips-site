import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const cfg = window.ROCLIPS_CONFIG || {};
const live = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
const sb = live ? createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;

const $app = document.getElementById("app");
const $banner = document.getElementById("banner");

/* ---------- tiny DOM helpers (no innerHTML, so user content can't inject HTML) ---------- */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "value") n.value = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return n;
}
function safeUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.href : "";
  } catch { return ""; }
}
function bg(el_, url) {
  const s = safeUrl(url);
  if (s) el_.style.backgroundImage = `url("${s.replace(/"/g, "%22")}")`;
}
const today = () => new Date().toISOString().slice(0, 10);
const isClosed = (c) => Boolean(c.deadline) && c.deadline < today();
const fmtDate = (d) => d ? new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "No deadline";
const splitList = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);

/* ---------- data layer: live (Supabase) or demo (this browser only) ---------- */
function liveStore() {
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  return {
    published: async () => ok(await sb.from("campaigns").select("*").eq("status", "published").order("created_at", { ascending: false })),
    all: async () => ok(await sb.from("campaigns").select("*").order("created_at", { ascending: false })),
    get: async (id) => ok(await sb.from("campaigns").select("*").eq("id", id).maybeSingle()),
    save: async (c) => {
      const row = { ...c };
      if (!row.id) delete row.id;
      return ok(await sb.from("campaigns").upsert(row).select().single());
    },
    remove: async (id) => { ok(await sb.from("campaigns").delete().eq("id", id)); },
    user: async () => (await sb.auth.getSession()).data.session?.user ?? null,
    login: async (email, password) => { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error; },
    logout: async () => { await sb.auth.signOut(); },
    isAdmin: async (user) => Boolean(ok(await sb.from("admins").select("user_id").eq("user_id", user.id).maybeSingle())),
  };
}

function demoStore() {
  const KEY = "roclips_demo_campaigns";
  const seed = [
    { id: crypto.randomUUID(), title: "Summer Clip Sprint", summary: "Post your best clips and earn per 1,000 views.", description: "Create short clips from our featured game and post them with the campaign hashtag.\n\nPayouts are made after the campaign closes.", payout: "$1.50 per 1,000 views", platforms: ["TikTok", "YouTube Shorts"], requirements: "Original clips only.\nMinimum 1,000 followers.", deadline: "2099-12-31", image_url: "", status: "published", created_at: new Date().toISOString() },
    { id: crypto.randomUUID(), title: "Launch Week Highlights", summary: "Show the launch moments that hit hardest.", description: "Edit highlight reels of launch week gameplay.", payout: "$200 flat", platforms: ["YouTube"], requirements: "Videos must be 30–60 seconds.", deadline: "2020-01-01", image_url: "", status: "published", created_at: new Date().toISOString() },
    { id: crypto.randomUUID(), title: "Draft: Autumn Campaign", summary: "Not public yet.", description: "", payout: "TBC", platforms: ["TikTok"], requirements: "", deadline: "", image_url: "", status: "draft", created_at: new Date().toISOString() },
  ];
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) return v; } catch {} localStorage.setItem(KEY, JSON.stringify(seed)); return structuredClone(seed); };
  const write = (v) => localStorage.setItem(KEY, JSON.stringify(v));
  return {
    published: async () => read().filter((c) => c.status === "published"),
    all: async () => read(),
    get: async (id) => read().find((c) => c.id === id) ?? null,
    save: async (c) => {
      const list = read();
      const row = { ...c, id: c.id || crypto.randomUUID(), created_at: c.created_at || new Date().toISOString() };
      const i = list.findIndex((x) => x.id === row.id);
      if (i >= 0) list[i] = row; else list.unshift(row);
      write(list);
      return row;
    },
    remove: async (id) => write(read().filter((c) => c.id !== id)),
    user: async () => (sessionStorage.getItem("roclips_demo_admin") ? { id: "demo", email: "demo" } : null),
    login: async () => { sessionStorage.setItem("roclips_demo_admin", "1"); },
    logout: async () => { sessionStorage.removeItem("roclips_demo_admin"); },
    isAdmin: async () => true,
  };
}

const store = live ? liveStore() : demoStore();

/* ---------- shared UI pieces ---------- */
function message(text, kind = "") { return el("div", { class: `msg ${kind}`, role: kind === "err" ? "alert" : "status" }, text); }
function statusTag(c) {
  if (c.status === "draft") return el("span", { class: "tag" }, "Draft");
  return isClosed(c) ? el("span", { class: "tag bad" }, "Closed") : el("span", { class: "tag good" }, "Open");
}
function campaignCard(c) {
  const thumb = el("div", { class: "thumb" });
  bg(thumb, c.image_url);
  return el("a", { class: "card", href: `#/campaign/${c.id}` },
    thumb,
    el("div", { class: "body" },
      el("div", { class: "row" }, statusTag(c)),
      el("h3", {}, c.title),
      el("p", {}, c.summary),
      c.payout && el("div", { class: "payout" }, c.payout),
      el("div", { class: "tags" }, (c.platforms || []).map((p) => el("span", { class: "tag" }, p))),
    ),
  );
}

/* ---------- views ---------- */
async function homeView() {
  $app.replaceChildren(el("p", {}, "Loading campaigns…"));
  let list;
  try { list = await store.published(); } catch (e) { return $app.replaceChildren(message("Could not load campaigns. " + e.message, "err")); }

  const search = el("input", { type: "search", placeholder: "Search campaigns", "aria-label": "Search campaigns" });
  const platforms = [...new Set(list.flatMap((c) => c.platforms || []))].sort();
  const platformSel = el("select", { "aria-label": "Filter by platform" }, el("option", { value: "" }, "All platforms"), platforms.map((p) => el("option", { value: p }, p)));
  const stateSel = el("select", { "aria-label": "Filter by status" },
    el("option", { value: "" }, "Open and closed"), el("option", { value: "open" }, "Open only"), el("option", { value: "closed" }, "Closed only"));
  const grid = el("div", { class: "grid" });

  function render() {
    const q = search.value.trim().toLowerCase();
    const shown = list.filter((c) =>
      (!q || [c.title, c.summary, c.description].join(" ").toLowerCase().includes(q)) &&
      (!platformSel.value || (c.platforms || []).includes(platformSel.value)) &&
      (!stateSel.value || (stateSel.value === "closed") === isClosed(c)));
    grid.replaceChildren(...(shown.length ? shown.map(campaignCard) : [el("div", { class: "empty" }, "No campaigns match.")]));
  }
  [search, platformSel, stateSel].forEach((n) => n.addEventListener("input", render));
  render();

  $app.replaceChildren(
    el("h1", {}, "Creator campaigns"),
    el("p", { class: "lead" }, "Browse open campaigns and see what you could earn."),
    el("div", { class: "toolbar" }, search, platformSel, stateSel),
    grid,
  );
}

async function campaignView(id) {
  $app.replaceChildren(el("p", {}, "Loading…"));
  let c;
  try { c = await store.get(id); } catch (e) { return $app.replaceChildren(message("Could not load this campaign. " + e.message, "err")); }
  if (!c) return $app.replaceChildren(el("p", {}, el("a", { href: "#/" }, "← All campaigns")), el("div", { class: "empty" }, "Campaign not found."));

  const hero = el("div", { class: "hero" });
  if (safeUrl(c.image_url)) bg(hero, c.image_url);
  $app.replaceChildren(el("div", { class: "detail" },
    el("a", { href: "#/" }, "← All campaigns"),
    safeUrl(c.image_url) && hero,
    el("div", {}, el("div", { class: "row" }, statusTag(c)), el("h1", {}, c.title), el("p", { class: "lead" }, c.summary)),
    el("dl", { class: "meta panel" },
      el("div", {}, el("dt", {}, "Payout"), el("dd", {}, c.payout || "TBC")),
      el("div", {}, el("dt", {}, "Deadline"), el("dd", {}, fmtDate(c.deadline))),
      el("div", {}, el("dt", {}, "Platforms"), el("dd", {}, (c.platforms || []).join(", ") || "Any")),
    ),
    c.description && el("section", { class: "panel" }, el("h2", { style: "margin-top:0" }, "About this campaign"), el("pre", {}, c.description)),
    c.requirements && el("section", { class: "panel" }, el("h2", { style: "margin-top:0" }, "Requirements"), el("pre", {}, c.requirements)),
  ));
}

async function adminView() {
  const user = await store.user();
  if (!user) return loginView();
  let admin = false;
  try { admin = await store.isAdmin(user); } catch (e) { return $app.replaceChildren(message("Could not check admin access. " + e.message, "err")); }
  if (!admin) {
    return $app.replaceChildren(
      el("h1", {}, "Admin"), message("This account is signed in but is not an admin.", "err"),
      el("p", {}, el("button", { class: "secondary", onclick: async () => { await store.logout(); adminView(); } }, "Sign out")));
  }
  return dashboardView();
}

function loginView() {
  const status = el("div");
  const email = el("input", { type: "email", id: "email", autocomplete: "username", required: true });
  const pass = el("input", { type: "password", id: "password", autocomplete: "current-password", required: true });
  const btn = el("button", { type: "submit" }, "Sign in");
  const form = el("form", { class: "stack", onsubmit: async (e) => {
    e.preventDefault();
    btn.disabled = true; status.replaceChildren();
    try { await store.login(email.value.trim(), pass.value); await adminView(); }
    catch (err) { status.replaceChildren(message("Sign-in failed. Check your email and password.", "err")); btn.disabled = false; }
  } },
    live ? null : message("Demo mode: any details work, and nothing is saved outside this browser.", ""),
    el("label", {}, "Email", email),
    el("label", {}, "Password", pass),
    btn, status);
  $app.replaceChildren(el("h1", {}, "Admin sign in"), form);
}

async function dashboardView(notice) {
  $app.replaceChildren(el("p", {}, "Loading…"));
  let list;
  try { list = await store.all(); } catch (e) { return $app.replaceChildren(message("Could not load campaigns. " + e.message, "err")); }

  const rows = list.map((c) => el("tr", {},
    el("td", {}, el("a", { href: `#/campaign/${c.id}` }, c.title)),
    el("td", {}, statusTag(c)),
    el("td", {}, fmtDate(c.deadline)),
    el("td", {}, el("div", { class: "row" },
      el("button", { class: "secondary", onclick: () => editorView(c) }, "Edit"),
      el("button", { class: "secondary", onclick: async () => { await store.save({ ...c, status: c.status === "published" ? "draft" : "published" }); dashboardView("Status updated."); } }, c.status === "published" ? "Unpublish" : "Publish"),
      el("button", { class: "danger", onclick: async () => { if (confirm(`Delete "${c.title}"? This cannot be undone.`)) { await store.remove(c.id); dashboardView("Campaign deleted."); } } }, "Delete"),
    )),
  ));

  $app.replaceChildren(
    el("div", { class: "row", style: "justify-content:space-between" },
      el("h1", {}, "Manage campaigns"),
      el("div", { class: "row" },
        el("button", { onclick: () => editorView(null) }, "New campaign"),
        el("button", { class: "secondary", onclick: async () => { await store.logout(); adminView(); } }, "Sign out"))),
    notice && message(notice, "ok"),
    list.length
      ? el("table", {}, el("thead", {}, el("tr", {}, ["Title", "Status", "Deadline", ""].map((h) => el("th", {}, h)))), el("tbody", {}, rows))
      : el("div", { class: "empty" }, "No campaigns yet. Create your first one."),
  );
}

function editorView(c) {
  const v = c || { title: "", summary: "", description: "", payout: "", platforms: [], requirements: "", deadline: "", image_url: "", status: "draft" };
  const f = {
    title: el("input", { type: "text", required: true, maxlength: 120, value: v.title }),
    summary: el("input", { type: "text", maxlength: 200, value: v.summary }),
    payout: el("input", { type: "text", maxlength: 120, value: v.payout }),
    platforms: el("input", { type: "text", value: (v.platforms || []).join(", ") }),
    deadline: el("input", { type: "date", value: v.deadline || "" }),
    image_url: el("input", { type: "url", placeholder: "https://…", value: v.image_url }),
    description: el("textarea", { value: v.description }),
    requirements: el("textarea", { value: v.requirements }),
    status: el("select", {}, el("option", { value: "draft" }, "Draft (hidden)"), el("option", { value: "published" }, "Published (visible)")),
  };
  f.status.value = v.status;
  const status = el("div");
  const form = el("form", { class: "stack", onsubmit: async (e) => {
    e.preventDefault();
    const image = f.image_url.value.trim();
    if (image && !safeUrl(image)) return status.replaceChildren(message("Image URL must start with http:// or https://", "err"));
    try {
      await store.save({
        ...(c ? { id: c.id, created_at: c.created_at } : {}),
        title: f.title.value.trim(), summary: f.summary.value.trim(), description: f.description.value,
        payout: f.payout.value.trim(), platforms: splitList(f.platforms.value), requirements: f.requirements.value,
        deadline: f.deadline.value || null, image_url: image, status: f.status.value,
      });
      dashboardView("Campaign saved.");
    } catch (err) { status.replaceChildren(message("Could not save. " + err.message, "err")); }
  } },
    el("label", {}, "Title", f.title),
    el("label", {}, "Short summary", f.summary),
    el("label", {}, "Payout", el("small", {}, "e.g. $1.50 per 1,000 views"), f.payout),
    el("label", {}, "Platforms", el("small", {}, "Comma separated, e.g. TikTok, YouTube Shorts"), f.platforms),
    el("label", {}, "Deadline", f.deadline),
    el("label", {}, "Image URL", f.image_url),
    el("label", {}, "Description", f.description),
    el("label", {}, "Requirements", f.requirements),
    el("label", {}, "Visibility", f.status),
    el("div", { class: "row" }, el("button", { type: "submit" }, "Save"), el("button", { type: "button", class: "secondary", onclick: () => dashboardView() }, "Cancel")),
    status);
  $app.replaceChildren(el("h1", {}, c ? "Edit campaign" : "New campaign"), form);
}

/* ---------- router ---------- */
async function route() {
  const parts = (location.hash.replace(/^#\/?/, "") || "").split("/");
  window.scrollTo(0, 0);
  try {
    if (parts[0] === "campaign" && parts[1]) await campaignView(decodeURIComponent(parts[1]));
    else if (parts[0] === "admin") await adminView();
    else await homeView();
  } catch (e) { $app.replaceChildren(message("Something went wrong. " + e.message, "err")); }
}

if (!live) {
  $banner.hidden = false;
  $banner.textContent = "Demo mode: no backend connected. Campaigns you create are stored only in this browser. See README.md to go live.";
}
window.addEventListener("hashchange", route);
route();
