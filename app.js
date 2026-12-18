/* Mayor's Realty — shared page logic (home previews, listings page, services grid) */
let WA = "https://wa.me/2347052564900";

/* ---------- site settings (edited from admin.html) ---------- */
function applySettings() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem("mr-settings")) || {}; } catch { return; }
  const digits = v => String(v || "").replace(/\D/g, "").replace(/^0/, "234");
  if (s.wa1) {
    WA = `https://wa.me/${digits(s.wa1)}`;
    document.querySelectorAll('a[href*="wa.me/"]').forEach(a => {
      a.href = a.href.replace(/https:\/\/wa\.me\/\d+/, WA);
    });
  }
  const plain = v => ({ text: v });
  const stat = v => { const [num, ...rest] = v.split("|"); return { html: `<b>${num.trim()}</b><span>${rest.join("|").trim()}</span>` }; };
  const updaters = {
    wa1: v => ({ href: `https://wa.me/${digits(v)}`, html: `💬 ${v}` }),
    wa2: v => ({ href: `https://wa.me/${digits(v)}`, html: `💬 ${v}` }),
    p1: v => ({ href: `tel:+${digits(v)}`, html: `📞 ${v}` }),
    p2: v => ({ href: `tel:+${digits(v)}`, html: `📞 ${v}` }),
    p3: v => ({ href: `tel:+${digits(v)}`, html: `📞 ${v}` }),
    lede: plain, banner: plain,
            aboutTitle: v => ({ html: v }),
    aboutP1: plain, aboutP2: plain, aboutP3: plain,
    aboutMission: plain, aboutVision: plain,
    stat1: stat, stat2: stat, stat3: stat, stat4: stat,
};
const keyMap = {
"about-title": "aboutTitle", "about-p1": "aboutP1", "about-p2": "aboutP2", "about-p3": "aboutP3",
"about-mission": "aboutMission", "about-vision": "aboutVision",
  };
  document.querySelectorAll("[data-mr]").forEach(el => {
    const tag = el.dataset.mr;
const key = keyMap[tag] || tag;
const fn = updaters[key];
    const val = s[key];
    if (!fn || !val) return;
    const r = fn(val);
    if (r.href) el.href = r.href;
    if (r.text !== undefined) el.textContent = r.text;
    else el.innerHTML = r.html;
  });
  // services overrides (services.js content)
  if (s.services && typeof SERVICES !== "undefined") {
    SERVICES.forEach(svc => {
      const ov = s.services[svc.slug];
      if (!ov) return;
      if (ov.title) svc.title = ov.title;
      if (ov.tagline) svc.tagline = ov.tagline;
      if (ov.desc) svc.desc = ov.desc;
    });
  }
}
const STATUS_LABEL = { new: "New", sale: "For Sale", rent: "For Rent", sold: "Sold" };

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
const $ = id => document.getElementById(id);

/* ---------- listings ---------- */
let allListings = [];

function chips(l) {
  return [
    l.beds ? `${l.beds} bed${l.beds > 1 ? "s" : ""}` : null,
    l.baths ? `${l.baths} bath${l.baths > 1 ? "s" : ""}` : null,
    l.sqm ? `${l.sqm.toLocaleString()}m²` : null,
    l.category,
  ].filter(Boolean).map(c => `<span class="chip">${esc(c)}</span>`).join("");
}

/* video: accept a YouTube/Vimeo link (or any embeddable URL) — returns embed URL or null */
function videoEmbed(l) {
  const u = (l.video || "").trim();
  if (!u) return null;
  if (u.startsWith("file:")) return u;
  const yt = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vm = u.match(/vimeo\.com\/(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return /^https?:\/\//.test(u) ? u : null;
}

function cardImg(l) {
  return `<div class="card-img">
    ${l.image ? `<img src="${esc(l.image)}" alt="${esc(l.title)}" loading="lazy" />` : `<div class="ph">Photo coming soon</div>`}
    <span class="status status-${l.status}">${STATUS_LABEL[l.status] || esc(l.status)}</span>
    ${videoEmbed(l) ? `<span class="vid-badge">▶ Video tour</span>` : ""}
  </div>`;
}

function listingCard(l) {
  return `
    <article class="card reveal ${l.status === "sold" ? "card-sold" : ""}" data-open="${l.id}" style="cursor:pointer">
      ${cardImg(l)}
      <div class="card-body">
        <h3>${esc(l.title)}</h3>
        <div class="card-loc">📍 ${esc(l.location)}</div>
        <div class="card-meta">${chips(l)}</div>
        <div class="card-price">${esc(l.price)}</div>
      </div>
      <div class="card-cta">${l.status === "sold" ? "Deal closed 🤝 View details" : "View details"} <span>→</span></div>
    </article>`;
}

/* homepage featured preview */
function renderFeatured() {
  const grid = $("featured-grid");
  if (!grid) return;
  const featured = allListings.filter(l => l.featured && l.status !== "sold").slice(0, 3);
  const list = featured.length ? featured : allListings.filter(l => l.status !== "sold").slice(0, 3);
  grid.innerHTML = list.length
    ? list.map(listingCard).join("")
    : `<p style="color:var(--muted);grid-column:1/-1">New listings coming soon — chat with us on WhatsApp.</p>`;
  observeReveals();
}

/* homepage quick search — live-filters the featured grid; submit jumps to the full listings page */
function renderHomeSearch() {
  const grid = $("featured-grid");
  const qEl = $("hs-q");
  if (!grid || !qEl) return;
  const q = qEl.value.trim().toLowerCase();
  const cat = $("hs-cat") ? $("hs-cat").value : "all";
  const type = $("hs-type") ? $("hs-type").value : "all";
  const st = $("hs-status") ? $("hs-status").value : "all";
  const list = allListings.filter(l =>
    (type === "all" || l.type === type) &&
    (st === "all" ? l.status !== "sold" : l.status === st) &&
    (cat === "all" || l.category === cat) &&
    (!q || (l.title + " " + l.location + " " + l.category).toLowerCase().includes(q))
  ).slice(0, 6);
  grid.innerHTML = list.length
    ? list.map(listingCard).join("")
    : `<p style="color:var(--muted);grid-column:1/-1">No listings match that search — try another keyword, or <a href="listings.html">browse all listings</a>.</p>`;
  observeReveals();
}

/* homepage video tours section — only shows when at least one listing has a video link */
function renderVideoSection() {
  const sec = $("video-section");
  const grid = $("video-grid");
  if (!sec || !grid) return;
  const withVideo = allListings.filter(l => videoEmbed(l)).slice(0, 3);
  if (!withVideo.length) { sec.hidden = true; return; }
  sec.hidden = false;
  grid.innerHTML = withVideo.map(l => `
    <article class="card reveal" data-open="${l.id}" style="cursor:pointer">
      ${cardImg(l)}
      <div class="card-body">
        <h3>${esc(l.title)}</h3>
        <div class="card-loc">📍 ${esc(l.location)}</div>
      </div>
    </article>`).join("");
  observeReveals();
}

/* full listings page */
function renderListings() {
  const grid = $("listings-grid");
  if (!grid) return;
  const type = $("f-type").value;
  const cat = $("f-category").value;
  const status = $("f-status").value;
  const q = $("f-search").value.trim().toLowerCase();
  const filtered = allListings.filter(l =>
    (type === "all" || l.type === type) &&
    (cat === "all" || l.category === cat) &&
    (status === "all" || l.status === status) &&
    (!q || (l.title + " " + l.location).toLowerCase().includes(q))
  );
  grid.innerHTML = filtered.length
    ? filtered.map(listingCard).join("")
    : `<p style="color:var(--muted);grid-column:1/-1">No listings match that filter. Try broadening it.</p>`;
  observeReveals();
}

/* ---------- listing modal ---------- */
function openListing(id) {
  const l = allListings.find(x => x.id === id);
  if (!l) return;
  const modal = $("modal");
  modal.innerHTML = `
    <button class="modal-close" onclick="closeModal()" aria-label="Close">✕</button>
    ${cardImg(l)}
    <div class="card-body" style="padding:26px">
      <h3 style="font-size:1.3rem">${esc(l.title)}</h3>
      <div class="card-loc">📍 ${esc(l.location)} · ${esc(l.id)}</div>
      <div class="card-meta">${chips(l)}</div>
      ${l.description ? `<p style="color:var(--muted);font-size:.92rem">${esc(l.description)}</p>` : ""}
 ${(() => { const v = videoEmbed(l); if (!v) return ""; if (v.startsWith("file:")) return `<div class="modal-video"><video controls playsinline id="mv-player" style="width:100%;display:block"></video></div>`; return `<div class="modal-video"><iframe src="${esc(v)}" title="Video tour — ${esc(l.title)}" allow="accelerometer; clipboard-write; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`; })()}
      <div class="card-price" style="font-size:1.5rem">${esc(l.price)}</div>
      ${l.status === "sold"
        ? `<p style="color:var(--muted);font-size:.85rem">This property has been sold — ask us about similar available opportunities.</p>`
        : `<a class="btn btn-wa" style="margin-top:8px" href="${WA}?text=${encodeURIComponent(`Hello Mayor's Realty, I'm interested in: ${l.title} (${l.id})`)}" target="_blank" rel="noopener">💬 Enquire on WhatsApp</a>`}
    </div>`;
  $("modal-bg").classList.add("open");
  document.body.style.overflow = "hidden";
 if (l.video && l.video.startsWith("file:")) {
 const vid = $("mv-player");
 getStoredVideo(l.video.slice(5)).then(blob => { if (blob && vid) vid.src = URL.createObjectURL(blob); });
 }
}

/* video blobs saved by the admin console live in IndexedDB on this machine */
const vidDB = typeof indexedDB !== "undefined" ? new Promise((res, rej) => {
 const rq = indexedDB.open("mr-videos", 1);
 rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains("v")) rq.result.createObjectStore("v"); };
 rq.onsuccess = () => res(rq.result);
 rq.onerror = () => rej(rq.error);
}) : null;
function getStoredVideo(id) {
 return vidDB ? vidDB.then(db => new Promise(res => {
 const tx = db.transaction("v", "readonly");
 const rq = tx.objectStore("v").get(id);
 rq.onsuccess = () => res(rq.result || null);
 rq.onerror = () => res(null);
 })).catch(() => null) : Promise.resolve(null);
}
function closeModal() {
  $("modal-bg").classList.remove("open");
  document.body.style.overflow = "";
}

/* ---------- services ---------- */
function serviceCard(s) {
  return `
    <a class="service reveal" href="service.html?id=${s.slug}">
      <div class="num">${s.num}</div>
      <div>
        <h3>${esc(s.title)} <span class="arrow">→</span></h3>
        <p>${esc(s.tagline)}</p>
      </div>
    </a>`;
}
function renderServices() {
  const grid = $("services-grid");      // services.html — all 10
  if (grid) grid.innerHTML = SERVICES.map(serviceCard).join("");
  const preview = $("services-preview"); // index.html — first 6
  if (preview) preview.innerHTML = SERVICES.slice(0, 6).map(serviceCard).join("");
  observeReveals();
}

/* ---------- data ---------- */
function loadListings() {
  const saved = localStorage.getItem("mr-listings");
  if (saved) { allListings = JSON.parse(saved); return Promise.resolve(); }
  return fetch("data/listings.json")
    .then(r => r.json())
    .then(d => { allListings = d.listings; })
    .catch(() => { allListings = []; });
}

/* ---------- reveal on scroll ---------- */
let io;
function observeReveals() {
  io = io || new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0.1 });
  document.querySelectorAll(".reveal:not(.in)").forEach(el => io.observe(el));
  // safety net: never leave in-viewport content hidden if the observer stalls
  clearTimeout(observeReveals._t);
  observeReveals._t = setTimeout(() => {
    document.querySelectorAll(".reveal:not(.in)").forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) el.classList.add("in");
    });
  }, 900);
}

/* ---------- typewriter ---------- */
const TYPED_WORDS = ["Global Properties.", "Dream Homes.", "Smart Investments.", "Verified Land.", "Lasting Value."];
function startTypewriter() {
  const el = $("typed");
  if (!el) return;
  let wi = 0, ci = 0, deleting = false;
  function tick() {
    const word = TYPED_WORDS[wi];
    ci += deleting ? -1 : 1;
    el.textContent = word.slice(0, ci);
    let delay = deleting ? 45 : 85;
    if (!deleting && ci === word.length) { deleting = true; delay = 1800; }
    else if (deleting && ci === 0) { deleting = false; wi = (wi + 1) % TYPED_WORDS.length; delay = 350; }
    setTimeout(tick, delay);
  }
  tick();
}

/* ---------- hero carousel ---------- */
function startCarousel() {
  const track = $("hero-track");
  const dots = [...document.querySelectorAll(".hero-dot")];
  if (!track) return;
  let i = 0, timer;
  function go(n) {
    i = (n + dots.length) % dots.length;
    track.style.transform = `translateX(-${i * (100 / dots.length)}%)`;
    dots.forEach((d, k) => d.classList.toggle("active", k === i));
  }
  function auto() { timer = setInterval(() => go(i + 1), 5000); }
  dots.forEach(d => d.addEventListener("click", () => { clearInterval(timer); go(+d.dataset.i); auto(); }));
  auto();
}

/* ---------- card 3D tilt on hover ---------- */
function startTilt() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const grid = $("listings-grid");
  if (!grid) return;
  grid.addEventListener("mousemove", e => {
    const card = e.target.closest(".card");
    if (!card) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = `translateY(-8px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`;
  });
  grid.addEventListener("mouseover", e => {
    const card = e.target.closest(".card");
    if (card) card.style.willChange = "transform";
  });
  grid.addEventListener("mouseout", e => {
    const card = e.target.closest(".card");
    if (card && !card.contains(e.relatedTarget)) {
      card.style.transform = "";
      card.style.willChange = "";
    }
  });
}

/* ---------- boot ---------- */
document.addEventListener("DOMContentLoaded", () => {
  applySettings();
  const yearEl = $("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
  startTypewriter();
  startCarousel();
  startTilt();
  renderServices();

  // Buy/Rent/All tabs (listings page)
  if ($("f-type")) {
    document.querySelectorAll(".sb-tab").forEach(tab => tab.addEventListener("click", () => {
      document.querySelectorAll(".sb-tab").forEach(t => t.classList.toggle("active", t === tab));
      $("f-type").value = tab.dataset.type;
      renderListings();
    }));
    ["f-type", "f-category", "f-status"].forEach(id => $(id).addEventListener("change", renderListings));
    $("f-search").addEventListener("input", renderListings);
    // accept ?q= from the homepage search
    const qs = new URLSearchParams(location.search);
    if (qs.get("q")) { $("f-search").value = qs.get("q"); }
    if (qs.get("type") && $("f-type")) {
      $("f-type").value = qs.get("type");
      document.querySelectorAll(".sb-tab").forEach(t => t.classList.toggle("active", t.dataset.type === qs.get("type")));
    }
    if (qs.get("status") && $("f-status")) $("f-status").value = qs.get("status");
    if (qs.get("cat") && $("f-category")) $("f-category").value = qs.get("cat");
  }

  // card click → modal (any page with cards)
  ["listings-grid", "featured-grid"].forEach(id => {
    const g = $(id);
    if (g) g.addEventListener("click", e => {
      const card = e.target.closest("[data-open]");
      if (card) openListing(card.dataset.open);
    });
  });
  if ($("modal-bg")) {
    $("modal-bg").addEventListener("click", e => { if (e.target.id === "modal-bg") closeModal(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
  }

  // mobile menu
  const burger = document.querySelector(".nav-burger");
  const navLinks = document.querySelector(".nav-links");
  if (burger && navLinks) {
    burger.addEventListener("click", () => {
      const open = navLinks.classList.toggle("open");
      burger.setAttribute("aria-expanded", open);
      burger.textContent = open ? "✕" : "☰";
    });
    navLinks.addEventListener("click", e => {
      if (e.target.tagName === "A") { navLinks.classList.remove("open"); burger.textContent = "☰"; }
    });
  }

  // homepage search bar
  const hsForm = $("home-search");
  if (hsForm) {
    $("hs-q").addEventListener("input", renderHomeSearch);
    $("hs-cat").addEventListener("change", renderHomeSearch);
    $("hs-status").addEventListener("change", renderHomeSearch);
    document.querySelectorAll("[data-htype]").forEach(tab => tab.addEventListener("click", () => {
      document.querySelectorAll("[data-htype]").forEach(t => t.classList.toggle("active", t === tab));
      $("hs-type").value = tab.dataset.htype;
      renderHomeSearch();
    }));
    hsForm.addEventListener("submit", e => {
      e.preventDefault();
      const p = new URLSearchParams();
      if ($("hs-q").value.trim()) p.set("q", $("hs-q").value.trim());
      if ($("hs-type").value !== "all") p.set("type", $("hs-type").value);
      if ($("hs-status").value !== "all") p.set("status", $("hs-status").value);
      if ($("hs-cat").value !== "all") p.set("cat", $("hs-cat").value);
      location.href = "listings.html?" + p.toString();
    });
  }

  loadListings().then(() => { renderListings(); renderFeatured(); renderVideoSection(); });
  observeReveals();
});