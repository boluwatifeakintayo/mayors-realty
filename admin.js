/* Mayor's Realty — admin console
 Phase 1: edits save to localStorage (instant on the live page, same browser).
 Phase 2: hook up GitHub/Supabase so edits publish to every visitor. */
const KEY = "mr-listings";
const SET_KEY = "mr-settings";
const INQ_KEY = "mr-inquiries";
const LOG_KEY = "mr-activity";
const ACC_KEY = "mr-admin";
const DEFAULT_ACC = { email: "admin@mayorsrealty.com", pw: "mayor2026" };

const $ = id => document.getElementById(id);
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function toast(msg) {
 const t = document.createElement("div");
 t.className = "toast"; t.textContent = msg;
 document.body.appendChild(t);
 setTimeout(() => t.remove(), 2400);
}

/* ---------- video files (IndexedDB — localStorage is too small) ---------- */
const vidDB = new Promise((res, rej) => {
 const rq = indexedDB.open("mr-videos", 1);
 rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains("v")) rq.result.createObjectStore("v"); };
 rq.onsuccess = () => res(rq.result);
 rq.onerror = () => rej(rq.error);
});
function saveVideo(id, blob) {
  return vidDB.then(db => new Promise(res => {
    const tx = db.transaction("v", "readwrite");
    tx.objectStore("v").put(blob, id);
    tx.oncomplete = () => res();
  }));
}
function deleteVideo(id) {
  return vidDB.then(db => new Promise(res => {
    const tx = db.transaction("v", "readwrite");
    tx.objectStore("v").delete(id);
    tx.oncomplete = () => res();
  }));
}
let videoFile = null;

/* ---------- account & auth ---------- */
function getAcc() { try { return JSON.parse(localStorage.getItem(ACC_KEY)) || DEFAULT_ACC; } catch { return DEFAULT_ACC; } }
function setAcc(a) { localStorage.setItem(ACC_KEY, JSON.stringify(a)); }

/* ---------- activity log ---------- */
function log(action) {
 const list = JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
 list.unshift({ t: Date.now(), action });
 localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(0, 200)));
 renderLog();
}
function renderLog() {
 const box = $("log-list");
 if (!box) return;
 const list = JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
 box.innerHTML = list.length
 ? list.map(e => `<div class="log-row"><time>${new Date(e.t).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time><div>${esc(e.action)}</div></div>`).join("")
 : `<p class="empty">No activity yet.</p>`;
}

/* ---------- login / views ---------- */
function show(dashboard) {
 $("login-screen").classList.toggle("hidden", dashboard);
 $("app").classList.toggle("hidden", !dashboard);
 if (dashboard) { renderAll(); renderLog(); }
}
$("login-form").addEventListener("submit", e => {
 e.preventDefault();
 const acc = getAcc();
 if ($("li-email").value.trim().toLowerCase() === acc.email.toLowerCase() && $("li-pw").value === acc.pw) {
 sessionStorage.setItem("mr-auth", "1");
 $("login-err").style.display = "none";
 log("Signed in");
 show(true);
 } else {
 $("login-err").style.display = "block";
 }
});
$("logout-btn").addEventListener("click", () => {
 log("Signed out");
 sessionStorage.removeItem("mr-auth");
 show(false);
});
document.querySelectorAll(".nav-btn").forEach(btn => btn.addEventListener("click", () => switchView(btn.dataset.view)));
document.querySelectorAll(".quick-card").forEach(btn => btn.addEventListener("click", () => switchView(btn.dataset.goto)));
function switchView(name) {
 document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.view === name));
 document.querySelectorAll(".view").forEach(v => v.classList.toggle("hidden", v.id !== "view-" + name));
 window.scrollTo({ top: 0 });
}

/* ---------- storage ---------- */
let listings = [];
let editId = null;
function load() {
 const saved = localStorage.getItem(KEY);
 if (saved) return Promise.resolve(JSON.parse(saved));
 return fetch("data/listings.json").then(r => r.json()).then(d => d.listings);
}
function persist() {
 localStorage.setItem(KEY, JSON.stringify(listings));
 render();
 renderTiles();
 renderMedia();
}

/* ---------- Facebook post → listing form ---------- */
const MONEY = /(?:₦|NGN|N\$)\s*[\d.,]+(?:\s*(?:million|m\b|k\b|thousand))?/i;
function importFromFacebook() {
 const t = $("fb-paste").value.trim();
 const msg = $("fb-import-msg");
 if (!t) { msg.textContent = "Paste the post text first."; return; }
 switchView("listings");
 const lines = t.split(/\n+/).map(l => l.replace(/^[^\w₦@#]+/, "").trim()).filter(Boolean);
 const titleLine = lines[0] || "";
 $("e-title").value = titleLine.replace(/\s*[-–|]\s*$/, "").slice(0, 120);
 const inM = titleLine.match(/\bin\s+([A-Za-z][A-Za-z .'-]{2,40})/i) || t.match(/\bin\s+([A-Za-z][A-Za-z .'-]{2,40})/i);
 if (inM) $("e-location").value = inM[1].replace(/[,，].*$/, "").trim();
 const pm = t.match(MONEY);
 if (pm) $("e-price").value = pm[0];
 const beds = t.match(/(\d+)\s*(?:bed(?:room)?s?)/i);
 if (beds) $("e-beds").value = beds[1];
 const baths = t.match(/(\d+)\s*(?:bath(?:room)?s?)/i);
 if (baths) $("e-baths").value = baths[1];
 const low = t.toLowerCase();
 if (/just sold|deal clos|sold out/.test(low)) $("e-status").value = "sold";
 else if (/for rent|to let/.test(low) && !/for sale/.test(low)) { $("e-type").value = "rent"; $("e-status").value = "rent"; }
 const cats = ["Residential", "Land", "Commercial", "Investment", "Short-Let", "Warehouse", "Mixed-Use"];
 const catHit = cats.find(c => low.includes(c.toLowerCase()));
 if (catHit) $("e-category").value = catHit;
 else if (/\bland\b|plot/.test(low)) $("e-category").value = "Land";
 else if (/short\s*-?\s*let|airbnb/.test(low)) $("e-category").value = "Short-Let";
 else if (/warehouse|factory/.test(low)) $("e-category").value = "Warehouse";
 else if (/shop|office|plaza/.test(low)) $("e-category").value = "Commercial";
 const desc = lines.slice(1).join(" ").slice(0, 400);
 if (desc) $("e-desc").value = desc;
 const filled = ["e-title", "e-location", "e-price"].filter(id => $(id).value).length;
 msg.textContent = "✓ Filled " + filled + " field" + (filled === 1 ? "" : "s") + " — review, add the photo, then Save.";
 window.scrollTo({ top: 0, behavior: "smooth" });
}
$("fb-import-btn").addEventListener("click", importFromFacebook);

/* ---------- listings form ---------- */
function readForm() {
 return {
 title: $("e-title").value.trim(),
 location: $("e-location").value.trim(),
 type: $("e-type").value,
 status: $("e-status").value,
 price: $("e-price").value.trim() || "Price on request",
 category: $("e-category").value,
 beds: +$("e-beds").value || 0,
 baths: +$("e-baths").value || 0,
 sqm: +$("e-sqm").value || 0,
 image: uploadImage || $("e-image").value.trim(),
 video: $("e-video").value.trim(),
 description: $("e-desc").value.trim(),
 featured: false,
 };
}

/* ---------- photo upload ---------- */
let uploadImage = null;
function handlePhotoFile(file) {
 if (!file || !file.type.startsWith("image/")) { alert("Please choose an image file."); return; }
 const reader = new FileReader();
 reader.onload = () => {
 const img = new Image();
 img.onload = () => {
 // resize to max 1200px wide, compress to keep storage small
 const scale = Math.min(1, 1200 / img.width);
 const cv = document.createElement("canvas");
 cv.width = Math.round(img.width * scale);
 cv.height = Math.round(img.height * scale);
 cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
 uploadImage = cv.toDataURL("image/jpeg", 0.72);
 $("e-photo-img").src = uploadImage;
 $("e-photo-prev").classList.remove("hidden");
 };
 img.src = reader.result;
 };
 reader.readAsDataURL(file);
}
$("e-photo").addEventListener("change", e => handlePhotoFile(e.target.files[0]));
$("e-video-file").addEventListener("change", e => {
 const f = e.target.files[0];
 if (!f) { videoFile = null; return; }
 if (!f.type.startsWith("video/")) { alert("Please choose a video file."); e.target.value = ""; return; }
 videoFile = f;
 $("e-video").value = "";
 $("e-video").placeholder = "Will use uploaded file: " + f.name;
});
$("e-photo-remove").addEventListener("click", () => {
 uploadImage = null;
 $("e-photo").value = "";
 $("e-photo-prev").classList.add("hidden");
});

function fillForm(l) {
 switchView("listings");
 editId = l.id;
 $("form-title").textContent = `Editing ${l.id}`;
 $("e-title").value = l.title; $("e-location").value = l.location;
 $("e-type").value = l.type; $("e-status").value = l.status;
 $("e-price").value = l.price; $("e-category").value = l.category;
 $("e-beds").value = l.beds; $("e-baths").value = l.baths; $("e-sqm").value = l.sqm;
 $("e-image").value = l.image && !l.image.startsWith("data:") ? l.image : "";
 $("e-video").value = l.video && !l.video.startsWith("file:") ? l.video : "";
 if (l.video && l.video.startsWith("file:")) $("e-video").placeholder = "Video file uploaded ✓ (choose a new file to replace)";
 $("e-desc").value = l.description || "";
 if (l.image) {
 uploadImage = l.image;
 $("e-photo-img").src = l.image;
 $("e-photo-prev").classList.remove("hidden");
 }
 $("cancel-btn").classList.remove("hidden");
 window.scrollTo({ top: 0, behavior: "smooth" });
}
$("save-btn").addEventListener("click", () => {
 const data = readForm();
 if (!data.title || !data.location) { alert("Title and location are required."); return; }
 if (editId) {
 if (videoFile) { data.video = "file:" + editId; saveVideo(editId, videoFile); }
 const i = listings.findIndex(l => l.id === editId);
 if (!videoFile) { const prevVid = listings[i].video; if (prevVid && prevVid.startsWith("file:")) data.video = prevVid; }
 listings[i] = { ...listings[i], ...data };
 log(`Updated listing ${editId} — ${data.title}`);
 } else {
 const maxN = listings.reduce((m, l) => Math.max(m, +String(l.id).replace(/\D/g, "") || 0), 0);
 const id = "MR-" + String(maxN + 1).padStart(3, "0");
 if (videoFile) { data.video = "file:" + id; saveVideo(id, videoFile); }
 listings.push({ id, ...data });
 log(`Added listing ${id} — ${data.title}`);
 }
 cancelEdit();
 persist();
 toast("Property saved ✓");
});
function cancelEdit() {
 editId = null;
 uploadImage = null;
 $("e-photo").value = "";
 $("e-photo-prev").classList.add("hidden");
 $("form-title").textContent = "Add New Property";
 ["e-title", "e-location", "e-price", "e-image", "e-video", "e-desc"].forEach(id => $(id).value = "");
 videoFile = null;
 $("e-video-file").value = "";
 $("e-beds").value = $("e-baths").value = $("e-sqm").value = 0;
 $("e-type").value = "sale"; $("e-status").value = "new"; $("e-category").value = "Residential";
 $("cancel-btn").classList.add("hidden");
}
$("cancel-btn").addEventListener("click", cancelEdit);

/* ---------- listings table ---------- */
function render() {
 $("count").textContent = `(${listings.length})`;
 $("rows").innerHTML = listings.map(l => `
 <tr>
 <td>${l.id}</td>
 <td>${esc(l.title)}</td>
 <td>${esc(l.location)}</td>
 <td>
 <select data-id="${l.id}" class="status-pick">
 ${["new", "sale", "rent", "sold"].map(s => `<option value="${s}" ${s === l.status ? "selected" : ""}>${s.toUpperCase()}</option>`).join("")}
 </select>
 </td>
 <td style="white-space:nowrap">
 <button class="row-btn" data-edit="${l.id}">Edit</button>
 <button class="row-btn del" data-del="${l.id}">Delete</button>
 </td>
 </tr>`).join("");
}
$("rows").addEventListener("click", e => {
 const edit = e.target.dataset.edit, del = e.target.dataset.del;
 if (edit) fillForm(listings.find(l => l.id === edit));
 if (del && confirm(`Delete ${del} — ${listings.find(l => l.id === del)?.title}?`)) {
 const t = listings.find(l => l.id === del)?.title;
 listings = listings.filter(l => l.id !== del);
 deleteVideo(del);
 log(`Deleted listing ${del} — ${t}`);
 persist();
 }
});
$("rows").addEventListener("change", e => {
 if (e.target.classList.contains("status-pick")) {
 const l = listings.find(x => x.id === e.target.dataset.id);
 l.status = e.target.value;
 if (e.target.value === "sold" && !/sold/i.test(l.price)) l.price = "SOLD";
 log(`Changed ${l.id} status to ${e.target.value.toUpperCase()}`);
 persist();
 }
});

/* ---------- enquiries ---------- */
function loadInquiries() { return JSON.parse(localStorage.getItem(INQ_KEY) || "[]"); }
function saveInquiries(list) { localStorage.setItem(INQ_KEY, JSON.stringify(list)); renderInquiries(); renderTiles(); }
function renderInquiries() {
 const list = loadInquiries();
 const unread = list.filter(i => !i.read).length;
 $("inq-badge").textContent = unread;
 $("inq-badge").classList.toggle("hidden", !unread);
 $("inq-count").textContent = list.length ? `(${list.length}${unread ? ", " + unread + " new" : ""})` : "";
 $("inq-empty").style.display = list.length ? "none" : "block";
 const digit = s => String(s).replace(/\D/g, "");
 $("inq-rows").innerHTML = list.map(i => `
 <tr style="${i.read ? "opacity:.55" : ""}">
 <td style="white-space:nowrap;font-size:.78rem">${new Date(i.date).toLocaleDateString()}<br/><span style="color:var(--muted)">${new Date(i.date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></td>
 <td>${i.read ? "" : "<b style='color:var(--gold)'>●</b> "}${esc(i.name)}${i.propertyId ? `<br/><span style="color:var(--muted);font-size:.75rem">Re: ${esc(i.propertyId)}</span>` : ""}</td>
 <td style="white-space:nowrap">${esc(i.phone)}${i.email ? `<br/><span style="color:var(--muted);font-size:.75rem">${esc(i.email)}</span>` : ""}</td>
 <td style="font-size:.82rem">${esc(i.interest || "General")}</td>
 <td style="max-width:320px;font-size:.83rem">${esc(i.message)}</td>
 <td style="white-space:nowrap">
 <a class="row-btn" style="text-decoration:none;display:inline-block" href="https://wa.me/${digit(i.phone).replace(/^0/, "234")}?text=${encodeURIComponent(`Hello ${i.name}, thank you for reaching out to Mayor's Realty about`)}" target="_blank" rel="noopener">Reply</a>
 <button class="row-btn" data-read="${i.id}">${i.read ? "Unread" : "Mark read"}</button>
 <button class="row-btn del" data-inq-del="${i.id}">Delete</button>
 </td>
 </tr>`).join("");
 // overview recent table (latest 5)
 $("recent-inq").innerHTML = list.slice(0, 5).map(i => `
 <tr>
 <td>${i.read ? "" : "<b style='color:var(--gold)'>●</b> "}${esc(i.name)}${i.email ? `<br/><span style="color:var(--muted);font-size:.75rem">${esc(i.email)}</span>` : ""}</td>
 <td style="font-size:.82rem">${esc(i.interest || "General")}</td>
 <td>${i.read ? "read" : "new"}</td>
 <td style="white-space:nowrap;font-size:.78rem">${new Date(i.date).toLocaleDateString()}</td>
 </tr>`).join("");
 $("recent-inq-empty").style.display = list.length ? "none" : "block";
}
$("inq-rows").addEventListener("click", e => {
 const read = e.target.dataset.read, del = e.target.dataset.inqDel;
 let list = loadInquiries();
 if (read) {
 const it = list.find(x => x.id === read);
 it.read = !it.read;
 log(`Marked enquiry from ${it.name} as ${it.read ? "read" : "unread"}`);
 saveInquiries(list);
 }
 if (del && confirm("Delete this enquiry?")) { saveInquiries(list.filter(x => x.id !== del)); }
});

/* ---------- overview tiles ---------- */
function renderTiles() {
 const inq = loadInquiries();
 const media = listings.filter(l => l.image).length;
 const tiles = [
 [listings.length, "Properties"],
 [inq.filter(i => !i.read).length, "New enquiries"],
 [media, "Media assets"],
 [typeof SERVICES !== "undefined" ? SERVICES.length : 10, "Services"],
 ];
 $("tiles").innerHTML = tiles.map(([n, label]) => `<div class="tile"><span>${label}</span><b>${n}</b></div>`).join("");
}

/* ---------- media ---------- */
function renderMedia() {
 const withPhotos = listings.filter(l => l.image);
 $("media-empty").style.display = withPhotos.length ? "none" : "block";
 $("media-grid").innerHTML = withPhotos.map(l => `
 <div class="media-item">
 <img src="${l.image}" alt="${esc(l.title)}" loading="lazy" />
 <div class="cap">${l.id} · ${esc(l.title)}</div>
 </div>`).join("");
}

/* ---------- site settings ---------- */
function loadSettings() { try { return JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch { return {}; } }
const SET_KEYS = ["wa1", "wa2", "p1", "p2", "p3", "lede", "banner",
 "stat1", "stat2", "stat3", "stat4",
 "aboutTitle", "aboutP1", "aboutP2", "aboutP3", "aboutMission", "aboutVision"];
const SET_FIELDS = { stat1: "s-stat1", stat2: "s-stat2", stat3: "s-stat3", stat4: "s-stat4", aboutTitle: "s-about-title", aboutP1: "s-about-p1", aboutP2: "s-about-p2", aboutP3: "s-about-p3", aboutMission: "s-about-mission", aboutVision: "s-about-vision" };
const setEl = k => $("s-" + k) || $(SET_FIELDS[k]);

function fillSettingsForm() {
 const s = loadSettings();
 SET_KEYS.forEach(k => { const el = setEl(k); if (el) el.value = s[k] || ""; });
 fillServiceEditors();
 const acc = getAcc();
 $("acc-email").value = acc.email;
}

function fillServiceEditors() {
 const s = loadSettings();
 const box = $("svc-editors");
 if (!box || typeof SERVICES === "undefined") return;
 box.innerHTML = SERVICES.map(svc => {
 const ov = (s.services && s.services[svc.slug]) || {};
 return `<div class="svc-editor" data-svc="${svc.slug}">
 <b>${svc.num} · ${esc(svc.title)}</b>
 <div class="form-grid">
 <div><label>Title</label><input class="svc-title" placeholder="${esc(svc.title)}" value="${esc(ov.title || "")}" /></div>
 <div><label>Tagline</label><input class="svc-tag" placeholder="${esc(svc.tagline)}" value="${esc(ov.tagline || "")}" /></div>
 <div style="grid-column:1/-1"><label>Description</label><textarea class="svc-desc" rows="2" placeholder="${esc(svc.desc)}">${esc(ov.desc || "")}</textarea></div>
 </div>
 </div>`;
 }).join("");
}

function saveServices() {
 const s = loadSettings();
 const svcs = {};
 document.querySelectorAll(".svc-editor").forEach(box => {
 const t = box.querySelector(".svc-title").value.trim();
 const g = box.querySelector(".svc-tag").value.trim();
 const d = box.querySelector(".svc-desc").value.trim();
 if (t || g || d) svcs[box.dataset.svc] = { title: t || undefined, tagline: g || undefined, desc: d || undefined };
 });
 if (Object.keys(svcs).length) s.services = svcs; else delete s.services;
 localStorage.setItem(SET_KEY, JSON.stringify(s));
 log(`Updated ${Object.keys(svcs).length} service page(s)`);
 toast("Services saved ✓");
}
$("svc-save").addEventListener("click", saveServices);

function collectSettings() {
 const s = {};
 SET_KEYS.forEach(k => { const el = setEl(k); if (el && el.value.trim()) s[k] = el.value.trim(); });
 const prev = loadSettings();
 if (prev.services) s.services = prev.services; // services edited on their own page
 return s;
}
$("settings-btn").addEventListener("click", () => {
 localStorage.setItem(SET_KEY, JSON.stringify(collectSettings()));
 log("Updated site settings");
 toast("Settings saved ✓");
});

/* ---------- account ---------- */
$("acc-save").addEventListener("click", () => {
 const acc = getAcc();
 const email = $("acc-email").value.trim().toLowerCase();
 const cur = $("acc-cur").value;
 const next = $("acc-pw").value;
 if (!email) { alert("Email cannot be empty."); return; }
 if (cur !== acc.pw) { alert("Current password is incorrect."); return; }
 const updated = { email, pw: next || acc.pw };
 setAcc(updated);
 $("acc-pw").value = ""; $("acc-cur").value = "";
 log("Updated account credentials");
 toast("Account updated ✓");
});

/* ---------- export ---------- */
$("export-btn").addEventListener("click", () => {
 const blob = new Blob([JSON.stringify({ listings }, null, 2)], { type: "application/json" });
 const a = document.createElement("a");
 a.href = URL.createObjectURL(blob);
 a.download = "listings.json";
 a.click();
 log("Exported listings.json");
});

/* ---------- boot ---------- */
function renderAll() { render(); renderInquiries(); renderTiles(); renderMedia(); }
load().then(data => {
 listings = data;
 fillSettingsForm();
 renderLog();
 if (sessionStorage.getItem("mr-auth") === "1") {
 show(true);
 } else {
 show(false);
 $("li-email").focus();
 }
});