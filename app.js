// ===== WordPool – İngilizce kelime kartları =====
// Kelimeler tarayıcının localStorage alanında saklanır.

const WORDS_KEY = "wordpool_words_v1";

// Havuzda yeterli kelime yoksa yanlış şık olarak kullanılacak kelimeler
const FILLER_TR = [
  "kitap", "pencere", "mutlu", "yavaş", "koşmak", "anlamak", "zor", "kolay",
  "deniz", "zaman", "cesur", "kıskanç", "sabırlı", "unutmak", "kazanmak",
  "değiştirmek", "tehlikeli", "önemli", "sessiz", "güçlü", "karar vermek",
  "beklemek", "yorgun", "merak etmek", "şaşırmak", "dikkatli", "ödünç almak",
  "kaçınmak", "gelişmek", "tahmin etmek", "utangaç", "kibar", "gereksiz",
];
const FILLER_EN = [
  "happy", "quickly", "decide", "careful", "window", "borrow", "forget",
  "brave", "quiet", "improve", "avoid", "polite", "strong", "wait", "tired",
  "important", "dangerous", "change", "guess", "patient", "curious", "honest",
];

const $ = (id) => document.getElementById(id);

let words = loadWords();
let newestId = null; // yeni eklenen kelime ("Yeni" etiketi alır)
let focusId = null;  // havuzdan tıklanan kelime (kartına kaydırılır)

function loadWords() {
  let list;
  try { list = JSON.parse(localStorage.getItem(WORDS_KEY)) || []; } catch { list = []; }
  // Eski sürümden gelen kayıtları yeni yapıya çevir
  return list.map(normalizeWord);
}

// Örnekler {en, tr} nesneleri olarak tutulur (eski kayıtlar düz metin olabilir)
function normalizeWord(w) {
  const ex = w.examples || (w.example ? [w.example] : []);
  return {
    pos: "", phonetic: "", def: "", tr: "", correct: 0, wrong: 0, added: Date.now(),
    ...w,
    examples: ex.map((e) => (typeof e === "string" ? { en: e, tr: "" } : e)),
  };
}
function saveWords() { localStorage.setItem(WORDS_KEY, JSON.stringify(words)); }

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function wordRe(word) { return new RegExp(`\\b(${escapeRe(word)}\\w*)`, "gi"); }

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const norm = (s) => String(s).trim().toLocaleLowerCase("tr");

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

// ===== Sayfa geçişi (#kartlar, #pratik, #havuz) =====
const ROUTES = { "#kartlar": "view-cards", "#pratik": "view-practice", "#havuz": "view-pool" };
function route() {
  const view = ROUTES[location.hash] || "view-search";
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === view));
  window.scrollTo(0, 0);
  if (view === "view-cards") renderCards();
  else if (view === "view-practice") startPractice();
  else if (view === "view-pool") { $("pool-search").value = ""; renderPool(); }
  else {
    $("q").value = "";
    $("search-status").textContent = "";
    $("q").focus();
  }
}
window.addEventListener("hashchange", route);

// ===== Sözlük / çeviri =====
async function fetchEnglishInfo(word) {
  const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
  if (!res.ok) return null;
  const data = await res.json();
  let phonetic = "", pos = "", def = "";
  const examples = [];
  for (const entry of data) {
    if (!phonetic) phonetic = entry.phonetic || entry.phonetics?.find((p) => p.text)?.text || "";
    for (const m of entry.meanings || []) {
      for (const d of m.definitions || []) {
        if (!def) { def = d.definition; pos = m.partOfSpeech; }
        if (d.example && examples.length < 3 && !examples.includes(d.example)) examples.push(d.example);
      }
    }
  }
  return { phonetic, pos, def, examples };
}

// Tatoeba: Türkçe çevirisi olan gerçek örnek cümleler
async function fetchSentences(word) {
  const url = `https://api.tatoeba.org/unstable/sentences?lang=eng&q=${encodeURIComponent("=" + word)}&sort=random&limit=6&trans:lang=tur`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.data || [])
    .map((s) => ({
      en: s.text,
      tr: (s.translations || []).flat().find((t) => t.lang === "tur")?.text || "",
    }))
    .filter((s) => s.en.length <= 120);
}

async function fetchTurkish(word) {
  const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(word)}&langpair=en|tr`);
  if (!res.ok) return "";
  const data = await res.json();
  const t = (data?.responseData?.translatedText || "").trim();
  return !t || norm(t) === norm(word) ? "" : t.toLocaleLowerCase("tr");
}

// ===== Kelime ekleme =====
async function addWord(raw, statusEl, button) {
  const word = raw.trim().toLowerCase();
  if (!word) {
    // Boş arama → kartlara git
    if (words.length) location.hash = "#kartlar";
    return;
  }
  if (!/^[a-z][a-z' -]*$/i.test(word)) {
    setStatus(statusEl, "Lütfen sadece İngilizce harfler kullan.", true);
    return;
  }

  const existing = words.find((w) => w.en.toLowerCase() === word);
  if (existing) {
    newestId = existing.id;
    toast(`“${word}” zaten kartlarında`);
    goToCards();
    return;
  }

  button.disabled = true;
  setStatus(statusEl, "🔎 Anlamı ve örnek cümleler aranıyor...");
  try {
    const [info, tr, sentences] = await Promise.all([
      fetchEnglishInfo(word).catch(() => null),
      fetchTurkish(word).catch(() => ""),
      fetchSentences(word).catch(() => []),
    ]);
    if (!info && !tr && !sentences.length) {
      setStatus(statusEl, `“${word}” bulunamadı. Yazımını kontrol eder misin?`, true);
      return;
    }
    const w = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      en: word,
      tr,
      def: info?.def || "",
      pos: info?.pos || "",
      phonetic: info?.phonetic || "",
      examples: mergeExamples(sentences, info?.examples || []),
      correct: 0, wrong: 0,
      added: Date.now(),
    };
    words.push(w);
    saveWords();
    newestId = w.id;
    setStatus(statusEl, "");
    goToCards();
  } finally {
    button.disabled = false;
  }
}

// Önce Türkçeli Tatoeba cümleleri, sonra sözlük örnekleri; en fazla 4
function mergeExamples(sentences, dictExamples) {
  const out = [];
  const seen = new Set();
  for (const s of [...sentences, ...dictExamples.map((en) => ({ en, tr: "" }))]) {
    const key = s.en.toLowerCase().replace(/[^a-z]/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length === 4) break;
  }
  return out;
}

function setStatus(el, msg, isError = false) {
  el.textContent = msg;
  el.classList.toggle("error", isError);
}

function goToCards() {
  if (location.hash === "#kartlar") renderCards();
  else location.hash = "#kartlar";
}

$("search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  addWord($("q").value, $("search-status"), e.submitter || e.target.querySelector("button"));
});
$("mini-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const btn = e.submitter || e.target.querySelector("button");
  addWord($("q2").value, $("cards-status"), btn).then(() => {
    if (!$("cards-status").classList.contains("error")) $("q2").value = "";
  });
});

// ===== Sorular =====
function trOptions(w) {
  const used = new Set([norm(w.tr)]);
  const wrong = [];
  for (const x of [...shuffle(words.map((o) => o.tr)), ...shuffle(FILLER_TR)]) {
    if (wrong.length === 3) break;
    if (x && !used.has(norm(x))) { used.add(norm(x)); wrong.push(x); }
  }
  return shuffle([w.tr, ...wrong]);
}

function enOptions(w) {
  const used = new Set([w.en.toLowerCase()]);
  const wrong = [];
  for (const x of [...shuffle(words.map((o) => o.en)), ...shuffle(FILLER_EN)]) {
    if (wrong.length === 3) break;
    if (!used.has(x.toLowerCase())) { used.add(x.toLowerCase()); wrong.push(x); }
  }
  return shuffle([w.en, ...wrong]);
}

function quizHtml(type, question, options, answer, wordId) {
  return `
    <div class="quiz" data-type="${type}" data-answer="${escapeHtml(answer)}" data-word-id="${wordId}">
      <p class="quiz-q">${question}</p>
      <div class="options">
        ${options.map((o) => `<button class="option" data-value="${escapeHtml(o)}">${escapeHtml(o)}</button>`).join("")}
      </div>
      <p class="quiz-result"></p>
    </div>`;
}

function questionsHtml(w) {
  let html = "";
  // 1) Türkçe anlam sorusu
  if (w.tr) {
    html += quizHtml("tr", `❓ <b>${escapeHtml(w.en)}</b> kelimesinin Türkçe anlamı nedir?`, trOptions(w), w.tr, w.id);
  }
  // 2) Tekrar sorusu: daha önce eklenen başka bir kelimeden
  const r = pickReviewWord(w);
  if (!r) {
    html += `<div class="quiz"><p class="quiz-q muted-q">🔁 Tekrar sorusu için daha fazla kelime ekle.</p></div>`;
    return html;
  }
  // Her yenilemede farklı bir örnek cümle seçilir
  const ex = shuffle(r.examples).find((e) => wordRe(r.en).test(e.en));
  if (ex) {
    const blanked = escapeHtml(ex.en).replace(wordRe(r.en), "_____");
    html += quizHtml(
      "blank",
      `🔁 Tekrar — Boşluğa hangi kelime gelir?<span class="blank-sentence">“${blanked}”</span>`,
      enOptions(r), r.en, r.id
    );
  } else if (r.tr) {
    html += quizHtml("tr", `🔁 Tekrar — <b>${escapeHtml(r.en)}</b> kelimesinin Türkçe anlamı nedir?`, trOptions(r), r.tr, r.id);
  }
  return html;
}

// Bu kart dışındaki kelimelerden rastgele biri; çok yanlış yapılanlar daha sık gelir
function pickReviewWord(w) {
  return pickWord(w.id);
}

// Sorulabilir kelime: Türkçe anlamı ya da kelimeyi içeren örnek cümlesi olan
function isAskable(x) {
  return !!x.tr || x.examples.some((e) => wordRe(x.en).test(e.en));
}

function pickWord(excludeId) {
  const pool = words.filter((x) => x.id !== excludeId && isAskable(x));
  if (!pool.length) return null;
  const weights = pool.map((x) => Math.max(0.3, 1 + x.wrong * 2 - x.correct * 0.5));
  let n = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    n -= weights[i];
    if (n <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

// ===== Kartlar =====
function trLineHtml(w) {
  if (!w.tr) {
    return `<div class="tr-line">Türkçe anlamı bulunamadı:
      <input class="tr-input" placeholder="sen yaz" /><button class="btn btn-green tr-save">Kaydet</button></div>`;
  }
  return `<div class="tr-line">Türkçe: <span class="hidden-tr">🔒 soruyu cevaplayınca görünecek</span><b class="hidden">${escapeHtml(w.tr)}</b></div>`;
}

function cardHtml(w) {
  const isNew = w.id === newestId;
  const examples = w.examples.length
    ? `<ul class="examples">${w.examples.map((e) => `
        <li>
          <span lang="en">${escapeHtml(e.en).replace(wordRe(w.en), "<mark>$1</mark>")}</span>
          ${e.tr ? `<button class="link-btn ex-toggle">Türkçesi</button><span class="ex-tr hidden">${escapeHtml(e.tr)}</span>` : ""}
        </li>`).join("")}</ul>`
    : `<p class="no-ex">Bu kelime için örnek cümle bulunamadı.</p>`;

  return `
  <article class="card ${isNew ? "is-new" : ""}" id="card-${w.id}" data-id="${w.id}">
    <div class="card-head">
      <h2>${escapeHtml(w.en)}</h2>
      ${w.phonetic ? `<span class="phonetic">${escapeHtml(w.phonetic)}</span>` : ""}
      <button class="icon-btn speak" title="Dinle">🔊</button>
      ${isNew ? `<span class="badge-new">Yeni</span>` : ""}
      <span class="spacer"></span>
      <button class="icon-btn delete" title="Sil">🗑️</button>
    </div>
    ${trLineHtml(w)}
    ${w.def ? `<p class="def">${w.pos ? `<span class="pos" lang="en">${escapeHtml(w.pos)}</span>` : ""}${escapeHtml(w.def)}</p>` : ""}

    <div class="section-title">Örnek cümleler</div>
    ${examples}

    <div class="questions">${questionsHtml(w)}</div>

    <div class="card-foot">
      <span>✅ ${w.correct} doğru · ❌ ${w.wrong} yanlış</span>
      <button class="link-btn refresh">🔄 Soruları yenile</button>
    </div>
  </article>`;
}

function renderCards() {
  const list = [...words].sort((a, b) => b.added - a.added);
  $("cards").innerHTML = list.length
    ? list.map(cardHtml).join("")
    : `<p class="center status">Henüz kelime yok. Yukarıdan ilk kelimeni ekle.</p>`;
  $("count").textContent = `${words.length} kelime`;
  const scrollId = newestId || focusId;
  if (scrollId) {
    const el = $("card-" + scrollId);
    if (el) {
      if (focusId) el.classList.add("is-new");
      requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
    newestId = null;
    focusId = null;
  } else {
    window.scrollTo(0, 0);
  }
}

function revealTr(card) {
  const line = card.querySelector(".tr-line");
  line?.querySelector(".hidden-tr")?.remove();
  line?.querySelector("b")?.classList.remove("hidden");
}

function updateFoot(card, w) {
  card.querySelector(".card-foot span").textContent = `✅ ${w.correct} doğru · ❌ ${w.wrong} yanlış`;
}

// Bir şıkka tıklanınca: işaretle, sonucu yaz, kelimenin doğru/yanlış sayısını güncelle.
// homeWord: sorunun gösterildiği kartın kelimesi (pratik ekranında null)
function answerQuiz(opt, homeWord = null) {
  const quiz = opt.closest(".quiz");
  const target = words.find((x) => x.id === quiz.dataset.wordId) || homeWord;
  const type = quiz.dataset.type;
  const answer = quiz.dataset.answer;
  const ok = opt.dataset.value === answer;
  quiz.querySelectorAll(".option").forEach((b) => {
    b.disabled = true;
    if (b.dataset.value === answer) b.classList.add("correct");
  });
  const result = quiz.querySelector(".quiz-result");
  const meaning = target !== homeWord && type === "blank" && target.tr ? ` = ${target.tr}` : "";
  if (ok) {
    target.correct++;
    result.textContent = ["Harika! 🎉", "Doğru! 👏", "Süper! ⭐", "Mükemmel! 🔥"][Math.floor(Math.random() * 4)] + (meaning ? `  (${answer}${meaning})` : "");
    result.className = "quiz-result ok";
  } else {
    target.wrong++;
    opt.classList.add("wrong");
    result.textContent = `Doğru cevap: ${answer}${meaning}`;
    result.className = "quiz-result bad";
  }
  saveWords();
  const targetCard = $("card-" + target.id);
  if (targetCard) updateFoot(targetCard, target);
  return { ok, target, type };
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  speechSynthesis.speak(u);
}

$("cards").addEventListener("click", (e) => {
  const card = e.target.closest(".card");
  if (!card) return;
  const w = words.find((x) => x.id === card.dataset.id);
  if (!w) return;

  // Şık seçimi
  const opt = e.target.closest(".option");
  if (opt && !opt.disabled) {
    const { target, type } = answerQuiz(opt, w);
    if (type === "tr" && target === w) revealTr(card);
    return;
  }

  if (e.target.closest(".speak")) return speak(w.en);

  const toggle = e.target.closest(".ex-toggle");
  if (toggle) {
    const tr = toggle.nextElementSibling;
    tr.classList.toggle("hidden");
    toggle.textContent = tr.classList.contains("hidden") ? "Türkçesi" : "Gizle";
    return;
  }

  if (e.target.closest(".refresh")) {
    card.querySelector(".questions").innerHTML = questionsHtml(w);
    return;
  }

  if (e.target.closest(".tr-save")) {
    const val = card.querySelector(".tr-input").value.trim();
    if (!val) return;
    w.tr = val.toLocaleLowerCase("tr");
    saveWords();
    card.outerHTML = cardHtml(w);
    return;
  }

  if (e.target.closest(".delete")) {
    if (!confirm(`“${w.en}” silinsin mi?`)) return;
    words = words.filter((x) => x.id !== w.id);
    saveWords();
    card.remove();
    $("count").textContent = `${words.length} kelime`;
    if (!words.length) renderCards();
  }
});

// ===== Yedekleme =====
$("btn-export").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ words }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `wordpool-yedek-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});

$("in-import").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const incoming = Array.isArray(data) ? data : data.words;
    if (!Array.isArray(incoming)) throw new Error();
    let added = 0;
    for (const w of incoming) {
      if (!w.en || words.some((x) => x.en.toLowerCase() === w.en.toLowerCase())) continue;
      words.push(normalizeWord({
        ...w,
        id: w.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      }));
      added++;
    }
    saveWords();
    renderCards();
    toast(`${added} kelime içe aktarıldı`);
  } catch {
    toast("Dosya okunamadı");
  }
  e.target.value = "";
});

// ===== Pratik yap =====
const PRACTICE_LENGTH = 10;
let session = null;

function practiceQuestionHtml(w) {
  const ex = shuffle(w.examples).find((e) => wordRe(w.en).test(e.en));
  // Türkçe anlam sorusu mu, boşluk doldurma mı? (ikisi de mümkünse rastgele)
  const useBlank = ex && (!w.tr || Math.random() < 0.5);
  if (useBlank) {
    const blanked = escapeHtml(ex.en).replace(wordRe(w.en), "_____");
    return quizHtml("blank",
      `✏️ Boşluğa hangi kelime gelir?<span class="blank-sentence">“${blanked}”</span>`,
      enOptions(w), w.en, w.id);
  }
  const ctx = ex
    ? `<p class="practice-ctx">${escapeHtml(ex.en).replace(wordRe(w.en), "<mark>$1</mark>")}</p>`
    : w.def ? `<p class="practice-ctx">${escapeHtml(w.def)}</p>` : "";
  return `
    <p class="quiz-q">❓ Bu kelimenin Türkçe anlamı nedir?</p>
    <div class="practice-word" lang="en">${escapeHtml(w.en)}
      <button class="icon-btn speak" data-word="${escapeHtml(w.en)}" title="Dinle">🔊</button></div>
    ${ctx}
    ${quizHtml("tr", "", trOptions(w), w.tr, w.id)}`;
}

function startPractice() {
  if (!words.some(isAskable)) {
    $("practice").innerHTML = `
      <div class="card center">
        <div class="big-emoji">📭</div>
        <h2>Havuzun boş</h2>
        <p class="status">Pratik yapmak için önce birkaç kelime ekle.</p>
        <a href="#" class="btn btn-green btn-wide">Kelime ekle</a>
      </div>`;
    return;
  }
  session = { index: 0, correct: 0, mistakes: [], lastId: null, answered: false };
  nextPracticeQuestion();
}

function nextPracticeQuestion() {
  if (session.index >= PRACTICE_LENGTH) return endPractice();
  const w = pickWord(session.lastId) || pickWord(null);
  session.lastId = w.id;
  session.answered = false;
  $("practice").innerHTML = `
    <div class="progress-row">
      <div class="progress"><div class="progress-bar" style="width:${(session.index / PRACTICE_LENGTH) * 100}%"></div></div>
      <span class="practice-count">${session.index + 1}/${PRACTICE_LENGTH}</span>
    </div>
    <div class="card practice">
      ${practiceQuestionHtml(w)}
      <button class="btn btn-green btn-wide practice-next hidden">Devam</button>
    </div>`;
}

function endPractice() {
  const wrong = PRACTICE_LENGTH - session.correct;
  const unique = [...new Map(session.mistakes.map((w) => [w.id, w])).values()];
  const ratio = session.correct / PRACTICE_LENGTH;
  $("practice").innerHTML = `
    <div class="progress-row"><div class="progress"><div class="progress-bar" style="width:100%"></div></div></div>
    <div class="card center">
      <div class="big-emoji">${ratio === 1 ? "🏆" : ratio >= 0.7 ? "🎉" : "💪"}</div>
      <h2>${ratio === 1 ? "Kusursuz!" : ratio >= 0.7 ? "Çok iyi!" : "Pratik tamamlandı!"}</h2>
      <div class="end-stats">
        <div class="end-box green"><small>Doğru</small><b>${session.correct}</b></div>
        <div class="end-box red"><small>Yanlış</small><b>${wrong}</b></div>
      </div>
      ${unique.length ? `<div style="text-align:left"><h3>Tekrar etmen gerekenler</h3><ul class="end-list">
        ${unique.map((w) => `<li><b>${escapeHtml(w.en)}</b>${w.tr ? " — " + escapeHtml(w.tr) : ""}</li>`).join("")}</ul></div>` : ""}
      <button class="btn btn-green btn-wide practice-again">Tekrar pratik yap</button>
    </div>`;
}

$("practice").addEventListener("click", (e) => {
  const opt = e.target.closest(".option");
  if (opt && !opt.disabled && session && !session.answered) {
    session.answered = true;
    const { ok, target } = answerQuiz(opt);
    if (ok) session.correct++;
    else session.mistakes.push(target);
    session.index++;
    document.querySelector("#practice .progress-bar").style.width = (session.index / PRACTICE_LENGTH) * 100 + "%";
    const next = document.querySelector(".practice-next");
    next.textContent = session.index >= PRACTICE_LENGTH ? "Sonuçları gör" : "Devam";
    next.classList.remove("hidden");
    next.focus();
    return;
  }
  if (e.target.closest(".practice-next")) return nextPracticeQuestion();
  if (e.target.closest(".practice-again")) return startPractice();
  const sp = e.target.closest(".speak");
  if (sp) speak(sp.dataset.word);
});

// Klavye: 1-4 şık seçer
document.addEventListener("keydown", (e) => {
  if (location.hash !== "#pratik" || !session || session.answered) return;
  const opts = document.querySelectorAll("#practice .option");
  if (/^[1-4]$/.test(e.key) && opts[Number(e.key) - 1]) opts[Number(e.key) - 1].click();
});

// ===== Kelime havuzu =====
function renderPool() {
  const q = $("pool-search").value.trim().toLocaleLowerCase("tr");
  const list = [...words]
    .sort((a, b) => b.added - a.added)
    .filter((w) => !q || w.en.toLowerCase().includes(q) || norm(w.tr).includes(q));
  $("pool-count").textContent = `(${words.length})`;
  $("pool-list").innerHTML = list.length
    ? list.map((w) => `
      <div class="pool-item" data-id="${w.id}" title="Kartını aç">
        <div class="grow">
          <div class="en">${escapeHtml(w.en)}</div>
          <div class="tr">${escapeHtml(w.tr || "—")}</div>
        </div>
        <span class="score">✅ ${w.correct} · ❌ ${w.wrong}</span>
      </div>`).join("")
    : `<p class="status">${words.length ? "Eşleşen kelime yok." : "Henüz kelime eklemedin."}</p>`;
}
$("pool-search").addEventListener("input", renderPool);
$("pool-list").addEventListener("click", (e) => {
  const item = e.target.closest(".pool-item");
  if (!item) return;
  focusId = item.dataset.id;
  location.hash = "#kartlar";
});

route();

// Uygulama gibi çalışma (ana ekran + çevrimdışı açılış)
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
