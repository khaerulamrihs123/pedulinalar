/* ============================================================
   PeduliNalar — logic bersama untuk welcome page & core page
   Versi proxy: semua panggilan AI lewat backend /api/*.
   Tidak ada API key yang disimpan atau dikirim dari browser.
   ============================================================ */

async function postJSON(url, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

/* ============================================================
   RIWAYAT PEMERIKSAAN — disimpan di localStorage browser
   Tidak dikirim ke server mana pun.
   ============================================================ */
const HISTORY_KEY = "pedulinalar_history_v1";
const HISTORY_MAX_ITEMS = 200;

function getHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistoryItem(item) {
  try {
    const list = getHistory();
    list.unshift(item);
    if (list.length > HISTORY_MAX_ITEMS) list.length = HISTORY_MAX_ITEMS;
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch (err) {
    console.warn("Gagal menyimpan riwayat:", err);
  }
}

function deleteHistoryItem(id) {
  const list = getHistory().filter((it) => it.id !== id);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
}

function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
}

/* ---------- Cek status server (badge kecil di sidebar) ---------- */
async function checkServerStatus(el) {
  if (!el) return;
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    if (data.ok && data.configured) {
      el.textContent = "Server siap";
      el.classList.remove("offline");
    } else {
      el.textContent = "API key server belum diset (.env)";
      el.classList.add("offline");
    }
  } catch {
    el.textContent = "Tidak bisa terhubung ke server";
    el.classList.add("offline");
  }
}

/* ============================================================
   WELCOME PAGE — Widget "Tanya AI" (FAQ)
   ============================================================ */
function initFaqWidget() {
  const askBtn = document.getElementById("faqAskBtn");
  if (!askBtn) return;

  const questionInput = document.getElementById("faqQuestion");
  const answerBox = document.getElementById("faqAnswer");
  const errorBox = document.getElementById("faqError");
  const statusEl = document.getElementById("serverStatusFaq");

  checkServerStatus(statusEl);

  askBtn.addEventListener("click", async () => {
    const question = questionInput.value.trim();

    errorBox.classList.remove("show");
    answerBox.classList.remove("show");

    if (!question) {
      errorBox.textContent = "Tulis pertanyaan Anda terlebih dahulu.";
      errorBox.classList.add("show");
      return;
    }

    askBtn.disabled = true;
    askBtn.textContent = "Memikirkan...";

    try {
      const { text } = await postJSON("/api/faq", { question });
      answerBox.textContent = text;
      answerBox.classList.add("show");
    } catch (err) {
      errorBox.textContent = "Terjadi kesalahan: " + err.message;
      errorBox.classList.add("show");
    } finally {
      askBtn.disabled = false;
      askBtn.textContent = "Tanya Sekarang";
    }
  });
}

/* ============================================================
   CORE PAGE — Form Pemeriksaan (Scan)
   ============================================================ */
function initScanPage() {
  const scanBtn = document.getElementById("scanBtn");
  if (!scanBtn) return;

  const modeButtons = document.querySelectorAll(".mode-toggle button");
  const textWrapper = document.getElementById("inputTeks");
  const linkWrapper = document.getElementById("inputLink");
  const fotoWrapper = document.getElementById("inputFoto");
  const textField = document.getElementById("textArea");
  const linkField = document.getElementById("linkArea");
  const loadingLine = document.getElementById("loadingLine");
  const resultBox = document.getElementById("scanResult");
  const resultBody = document.getElementById("scanResultBody");
  const resultMeta = document.getElementById("scanResultMeta");
  const errorBox = document.getElementById("scanError");
  const statusEl = document.getElementById("serverStatusScan");

  // Elemen mode Foto
  const photoDropzone = document.getElementById("photoDropzone");
  const photoDropzoneEmpty = document.getElementById("photoDropzoneEmpty");
  const photoPreview = document.getElementById("photoPreview");
  const photoFileInput = document.getElementById("photoFileInput");
  const photoCameraInput = document.getElementById("photoCameraInput");
  const photoCameraBtn = document.getElementById("photoCameraBtn");
  const photoUploadBtn = document.getElementById("photoUploadBtn");
  const photoRemoveBtn = document.getElementById("photoRemoveBtn");
  const photoNote = document.getElementById("photoNote");

  checkServerStatus(statusEl);

  let mode = "teks";
  let caseCounter = 1;
  let currentImage = null; // { base64, mimeType }

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      mode = btn.dataset.mode;
      modeButtons.forEach((b) => b.classList.toggle("active", b === btn));
      textWrapper.style.display = mode === "teks" ? "block" : "none";
      linkWrapper.style.display = mode === "link" ? "block" : "none";
      if (fotoWrapper) fotoWrapper.style.display = mode === "foto" ? "block" : "none";
    });
  });

  /* ---------- Logika upload / kamera foto ---------- */
  function readFileAsImage(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      errorBox.textContent = "File yang dipilih bukan gambar.";
      errorBox.classList.add("show");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result; // data:image/xxx;base64,....
      const base64 = dataUrl.split(",")[1];
      currentImage = { base64, mimeType: file.type, previewUrl: dataUrl };
      photoPreview.src = dataUrl;
      photoPreview.style.display = "block";
      photoDropzoneEmpty.style.display = "none";
      photoRemoveBtn.style.display = "inline-flex";
      errorBox.classList.remove("show");
    };
    reader.readAsDataURL(file);
  }

  if (photoDropzone) {
    photoDropzone.addEventListener("click", () => {
      if (!currentImage) photoFileInput.click();
    });
    photoDropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      photoDropzone.classList.add("dragover");
    });
    photoDropzone.addEventListener("dragleave", () => {
      photoDropzone.classList.remove("dragover");
    });
    photoDropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      photoDropzone.classList.remove("dragover");
      const file = e.dataTransfer.files?.[0];
      readFileAsImage(file);
    });
  }

  photoUploadBtn?.addEventListener("click", () => photoFileInput.click());
  photoCameraBtn?.addEventListener("click", () => photoCameraInput.click());
  photoFileInput?.addEventListener("change", (e) => readFileAsImage(e.target.files?.[0]));
  photoCameraInput?.addEventListener("change", (e) => readFileAsImage(e.target.files?.[0]));
  photoRemoveBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    currentImage = null;
    photoPreview.style.display = "none";
    photoPreview.src = "";
    photoDropzoneEmpty.style.display = "block";
    photoRemoveBtn.style.display = "none";
    photoFileInput.value = "";
    photoCameraInput.value = "";
  });

  function parseVerdict(rawText) {
    const match = rawText.match(/VERDICT:\s*(AMAN|PERLU_KONFIRMASI|BERPOTENSI_HOAKS)/i);
    const cleanText = rawText.replace(/VERDICT:\s*(AMAN|PERLU_KONFIRMASI|BERPOTENSI_HOAKS)/i, "").trim();
    let label = "ANALISIS SELESAI";
    let cls = "amber";
    let verdictKey = "PERLU_KONFIRMASI";
    if (match) {
      const v = match[1].toUpperCase();
      verdictKey = v;
      if (v === "AMAN") { label = "TERVERIFIKASI AMAN"; cls = "teal"; }
      else if (v === "BERPOTENSI_HOAKS") { label = "BERPOTENSI HOAKS"; cls = "red"; }
      else { label = "PERLU KONFIRMASI"; cls = "amber"; }
    }
    return { label, cls, cleanText, verdictKey };
  }

  scanBtn.addEventListener("click", async () => {
    errorBox.classList.remove("show");
    resultBox.classList.remove("show");
    resultBox.querySelector(".verdict-stamp")?.remove();

    let content = "";
    if (mode === "teks") content = textField.value.trim();
    else if (mode === "link") content = linkField.value.trim();

    if (mode !== "foto" && !content) {
      errorBox.textContent = "Mohon masukkan input terlebih dahulu.";
      errorBox.classList.add("show");
      return;
    }
    if (mode === "foto" && !currentImage) {
      errorBox.textContent = "Mohon ambil foto atau unggah gambar terlebih dahulu.";
      errorBox.classList.add("show");
      return;
    }

    scanBtn.disabled = true;
    loadingLine.style.display = "flex";

    try {
      let rawText;
      let historyContentLabel;
      let historyThumb = null;

      if (mode === "foto") {
        const note = photoNote?.value.trim() || "";
        const { text } = await postJSON("/api/scan-image", {
          imageData: currentImage.base64,
          mimeType: currentImage.mimeType,
          note,
        });
        rawText = text;
        historyContentLabel = note ? `[Foto] ${note}` : "[Foto] Gambar diunggah untuk dianalisis";
        historyThumb = currentImage.previewUrl;
      } else {
        const { text } = await postJSON("/api/scan", { content, mode });
        rawText = text;
        historyContentLabel = content;
      }

      const { label, cls, cleanText, verdictKey } = parseVerdict(rawText);

      resultBody.textContent = cleanText;
      resultMeta.textContent = `BERKAS #${String(caseCounter).padStart(3, "0")} · ${new Date().toLocaleString("id-ID")}`;
      caseCounter += 1;

      const stamp = document.createElement("div");
      stamp.className = `verdict-stamp ${cls === "red" ? "" : cls}`;
      stamp.textContent = label;
      resultBox.appendChild(stamp);

      resultBox.classList.add("show");

      saveHistoryItem({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        mode,
        content: historyContentLabel,
        thumb: historyThumb,
        result: cleanText,
        verdict: verdictKey,
        verdictLabel: label,
        verdictClass: cls,
        timestamp: Date.now(),
      });
    } catch (err) {
      errorBox.textContent = "Terjadi kesalahan teknis: " + err.message;
      errorBox.classList.add("show");
    } finally {
      scanBtn.disabled = false;
      loadingLine.style.display = "none";
    }
  });
}

/* ============================================================
   HISTORY PAGE — Riwayat Pemeriksaan
   ============================================================ */
function initHistoryPage() {
  const listEl = document.getElementById("historyList");
  if (!listEl) return;

  const emptyEl = document.getElementById("historyEmpty");
  const searchInput = document.getElementById("historySearch");
  const filterSelect = document.getElementById("historyFilter");
  const clearBtn = document.getElementById("historyClearBtn");

  const MODE_LABEL = { teks: "Teks", link: "Link Video", foto: "Foto" };

  function render() {
    const all = getHistory();
    const query = (searchInput?.value || "").trim().toLowerCase();
    const filterVerdict = filterSelect?.value || "all";

    const filtered = all.filter((item) => {
      const matchesQuery = !query ||
        item.content?.toLowerCase().includes(query) ||
        item.result?.toLowerCase().includes(query);
      const matchesVerdict = filterVerdict === "all" || item.verdict === filterVerdict;
      return matchesQuery && matchesVerdict;
    });

    listEl.innerHTML = "";

    if (!all.length) {
      emptyEl.style.display = "block";
      listEl.style.display = "none";
      return;
    }
    emptyEl.style.display = "none";
    listEl.style.display = "flex";

    if (!filtered.length) {
      const noResult = document.createElement("p");
      noResult.className = "helper";
      noResult.textContent = "Tidak ada riwayat yang cocok dengan pencarian/filter ini.";
      listEl.appendChild(noResult);
      return;
    }

    filtered.forEach((item) => {
      const card = document.createElement("div");
      card.className = "history-card";

      const pill = document.createElement("span");
      pill.className = `history-verdict-pill ${item.verdictClass === "red" ? "" : item.verdictClass || ""}`;
      pill.textContent = item.verdictLabel || "ANALISIS";
      card.appendChild(pill);

      const head = document.createElement("div");
      head.className = "history-card-head";
      const meta = document.createElement("span");
      meta.className = "history-card-meta";
      meta.textContent = `${MODE_LABEL[item.mode] || item.mode} · ${new Date(item.timestamp).toLocaleString("id-ID")}`;
      head.appendChild(meta);
      card.appendChild(head);

      if (item.thumb) {
        const thumbImg = document.createElement("img");
        thumbImg.src = item.thumb;
        thumbImg.alt = "Gambar yang diperiksa";
        thumbImg.style.maxWidth = "140px";
        thumbImg.style.maxHeight = "140px";
        thumbImg.style.borderRadius = "3px";
        thumbImg.style.display = "block";
        thumbImg.style.marginBottom = "10px";
        card.appendChild(thumbImg);
      }

      const content = document.createElement("div");
      content.className = "history-card-content";
      content.textContent = item.content || "(tidak ada konten)";
      card.appendChild(content);

      const result = document.createElement("div");
      result.className = "history-card-result";
      result.textContent = item.result || "";
      card.appendChild(result);

      const foot = document.createElement("div");
      foot.className = "history-card-foot";

      const expandBtn = document.createElement("button");
      expandBtn.type = "button";
      expandBtn.textContent = "Lihat Selengkapnya";
      expandBtn.addEventListener("click", () => {
        content.classList.toggle("expanded");
        expandBtn.textContent = content.classList.contains("expanded") ? "Tutup" : "Lihat Selengkapnya";
      });
      foot.appendChild(expandBtn);

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.textContent = "Hapus";
      deleteBtn.addEventListener("click", () => {
        deleteHistoryItem(item.id);
        render();
      });
      foot.appendChild(deleteBtn);

      card.appendChild(foot);
      listEl.appendChild(card);
    });
  }

  searchInput?.addEventListener("input", render);
  filterSelect?.addEventListener("change", render);
  clearBtn?.addEventListener("click", () => {
    if (confirm("Hapus semua riwayat pemeriksaan di perangkat ini? Tindakan ini tidak dapat dibatalkan.")) {
      clearHistory();
      render();
    }
  });

  render();
}

/* ============================================================
   WATERMARK BACKGROUND — "SPENSA CORE" berulang
   ============================================================ */
function initWatermark() {
  const el = document.querySelector(".watermark");
  if (!el) return;
  const wordCount = 140; // cukup banyak untuk menutupi layar lebar & tinggi
  const frag = document.createDocumentFragment();
  for (let i = 0; i < wordCount; i++) {
    const span = document.createElement("span");
    span.textContent = "SPENSA CORE";
    frag.appendChild(span);
  }
  el.appendChild(frag);
}

/* ============================================================
   1. SMOOTH ANIMATION — reveal elemen saat masuk viewport
   ============================================================ */
function initRevealAnimations() {
  const targets = document.querySelectorAll(".reveal, .reveal-stagger");
  if (!targets.length) return;

  if (!("IntersectionObserver" in window)) {
    targets.forEach((el) => el.classList.add("in-view"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
  );

  targets.forEach((el) => observer.observe(el));
}

/* ============================================================
   2. PARALLAX EFFECT — layer hero bergerak beda kecepatan
   ============================================================ */
function initParallax() {
  const layers = document.querySelectorAll(".parallax-layer");
  if (!layers.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  let ticking = false;
  function update() {
    const y = window.scrollY;
    layers.forEach((el) => {
      const speed = parseFloat(el.dataset.speed || "0.2");
      el.style.transform = `translateY(${y * speed}px)`;
    });
    ticking = false;
  }
  window.addEventListener("scroll", () => {
    if (!ticking) {
      requestAnimationFrame(update);
      ticking = true;
    }
  });
  update();
}

document.addEventListener("DOMContentLoaded", () => {
  initWatermark();
  initFaqWidget();
  initScanPage();
  initHistoryPage();
  initRevealAnimations();
  initParallax();
});
