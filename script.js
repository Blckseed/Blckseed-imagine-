// ===== EDIT HERE: endpoint =====
const API_ENDPOINT = "/api/generate";
// ===============================
const TIMEOUT = 60000, HKEY = "seedbot_history", HMAX = 6;
const MESSAGES = ["Planting your idea...", "Mixing neon colors...", "Sketching the details...", "Adding the final glow...", "Almost there..."];
const $ = (id) => document.getElementById(id);
const el = {
  prompt: $("prompt"), counter: $("counter"), btn: $("generateBtn"), loading: $("loading"),
  bar: $("bar"), status: $("status"), timer: $("timer"), sparkles: $("sparkles"),
  error: $("error"), errorMsg: $("errorMsg"), retry: $("retryBtn"), result: $("result"),
  pic: $("pic"), img: $("resultImg"), download: $("downloadBtn"), copy: $("copyBtn"),
  again: $("againBtn"), histBox: $("histBox"), history: $("history")
};
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let style = "", busy = false, current = { url: "", prompt: "" }, timers = {};

const show = (node, on) => node.classList.toggle("hidden", !on);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function updateCounter() { el.counter.textContent = el.prompt.value.length; }
el.prompt.addEventListener("input", updateCounter);
el.prompt.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") generate();
});
$("chips").addEventListener("click", (e) => {
  const b = e.target.closest(".chip");
  if (!b) return;
  el.prompt.value = b.dataset.text; updateCounter(); el.prompt.focus();
});
$("styles").addEventListener("click", (e) => {
  const b = e.target.closest(".sty");
  if (!b) return;
  style = b.dataset.style;
  document.querySelectorAll(".sty").forEach((s) => s.setAttribute("aria-pressed", s === b));
});

function spawnSparkles() {
  el.sparkles.innerHTML = "";
  for (let i = 0; i < 14; i++) {
    const s = document.createElement("span");
    s.className = "sp";
    s.style.cssText = `--x:${Math.random() * 100}%;--s:${3 + Math.random() * 5}px;--d:${3 + Math.random() * 3}s;--w:${Math.random() * 3}s`;
    el.sparkles.appendChild(s);
  }
}

function startLoading() {
  busy = true; el.btn.disabled = true; el.btn.textContent = "Generating...";
  show(el.error, false); show(el.result, false); show(el.loading, true);
  let p = 0, s = 0, m = 0;
  el.bar.style.width = "0%"; el.timer.textContent = "0s"; el.status.textContent = MESSAGES[0];
  if (!reduce) spawnSparkles();
  timers.bar = setInterval(() => { p += (90 - p) * 0.03; el.bar.style.width = p + "%"; }, 200);
  timers.sec = setInterval(() => { s++; el.timer.textContent = s + "s"; }, 1000);
  timers.msg = setInterval(() => {
    el.status.classList.add("fade");
    setTimeout(() => {
      m = (m + 1) % MESSAGES.length;
      el.status.textContent = MESSAGES[m];
      el.status.classList.remove("fade");
    }, 250);
  }, 3000);
}

function stopLoading(done) {
  Object.values(timers).forEach(clearInterval);
  if (done) el.bar.style.width = "100%";
  busy = false; el.btn.disabled = false; el.btn.textContent = "Generate";
}

function showError(msg) {
  el.errorMsg.textContent = msg;
  show(el.result, false); show(el.error, true);
}

function confetti() {
  const cols = ["#00d4ff", "#ffd23f", "#fff4d6", "#1f6bff"];
  for (let i = 0; i < 28; i++) {
    const c = document.createElement("i");
    const a = Math.random() * 6.28, d = 80 + Math.random() * 120;
    c.className = "conf";
    c.style.cssText = `background:${cols[i % 4]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px`;
    el.pic.appendChild(c);
    setTimeout(() => c.remove(), 1100);
  }
}

function showResult(url, prompt, celebrate) {
  current = { url, prompt };
  el.img.alt = "AI generated image: " + prompt;
  el.img.classList.remove("reveal");
  el.img.src = url;
  if (celebrate) el.img.classList.add("reveal");
  show(el.error, false); show(el.result, true);
  el.pic.style.animation = "none"; void el.pic.offsetWidth; el.pic.style.animation = "";
  if (celebrate && !reduce) confetti();
  el.result.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
}

async function generate() {
  if (busy) return;
  const text = el.prompt.value.trim();
  if (!text) { showError("Please type an idea first."); el.prompt.focus(); return; }
  const full = style ? text + ", " + style : text;
  startLoading();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: full }),
      signal: ctrl.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.error || "Something went wrong. Please try again.");
      err.status = res.status;
      throw err;
    }
    stopLoading(true);
    await wait(400);
    show(el.loading, false);
    showResult(data.url, text, true);
    saveHistory(data.url, text);
  } catch (e) {
    stopLoading(false); show(el.loading, false);
    showError(
      e.name === "AbortError" ? "That took too long. Please try again." :
      e.status === 429 ? "Too many requests. Wait a moment, then retry." :
      e instanceof TypeError ? "Network problem. Check your connection and retry." :
      e.message
    );
  } finally { clearTimeout(t); }
}

async function downloadImage() {
  const ext = current.url.startsWith("data:image/png") ? "png" : "jpg";
  try {
    const blob = await (await fetch(current.url)).blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "seed-bot-" + Date.now() + "." + ext;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch (e) {
    const w = window.open("");
    if (w) w.document.write('<img src="' + current.url + '" style="max-width:100%">');
  }
}

async function copyPrompt() {
  try { await navigator.clipboard.writeText(current.prompt); }
  catch (e) {
    const t = document.createElement("textarea");
    t.value = current.prompt; document.body.appendChild(t); t.select();
    document.execCommand("copy"); t.remove();
  }
  el.copy.textContent = "Copied!";
  setTimeout(() => (el.copy.textContent = "Copy Prompt"), 1500);
}

function again() {
  show(el.result, false); show(el.error, false);
  window.scrollTo({ top: 0 }); el.prompt.focus();
}

// ---- History (downscaled 640px JPEG copies) ----
function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HKEY)) || []; } catch (e) { return []; }
}

function thumb(url) {
  return new Promise((resolve) => {
    const i = new Image();
    i.onload = () => {
      const k = Math.min(1, 640 / Math.max(i.width, i.height));
      const c = document.createElement("canvas");
      c.width = Math.round(i.width * k); c.height = Math.round(i.height * k);
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.8));
    };
    i.onerror = () => resolve(null);
    i.src = url;
  });
}

async function saveHistory(url, prompt) {
  const img = await thumb(url);
  if (!img) return;
  let list = loadHistory();
  list.unshift({ prompt, img });
  list = list.slice(0, HMAX);
  while (list.length) {
    try { localStorage.setItem(HKEY, JSON.stringify(list)); break; }
    catch (e) { list.pop(); } // storage full: drop oldest
  }
  renderHistory();
}

function renderHistory() {
  const list = loadHistory();
  show(el.histBox, list.length > 0);
  el.history.innerHTML = "";
  list.forEach((h) => {
    const b = document.createElement("button");
    const i = document.createElement("img");
    b.type = "button";
    b.setAttribute("aria-label", "Reopen: " + h.prompt);
    i.src = h.img; i.alt = "";
    b.appendChild(i);
    b.onclick = () => showResult(h.img, h.prompt, false);
    el.history.appendChild(b);
  });
}

el.btn.onclick = generate;
el.retry.onclick = generate;
el.download.onclick = downloadImage;
el.copy.onclick = copyPrompt;
el.again.onclick = again;
updateCounter();
renderHistory();
