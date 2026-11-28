import { supabase, loadCards, saveCard, setUnderstanding, deleteCard, loadDecks, saveDeck, deleteDeck, cleanTags } from "./db.js";
import { parseQuery } from "./tagQuery.js";

const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const btn = (text, fn, cls) => { const b = el("button", text, cls); b.type = "button"; b.onclick = fn; return b; };
const say = (node, text, ok = true) => { node.textContent = text; node.className = ok ? "ok" : "error"; };

let cards = [], decks = [], editingId = null, studyCard = null;

// ---------- Auth ----------
async function credentials() {
  const email = $("email").value.trim(), password = $("password").value;
  if (!email || !password) { say($("authMsg"), "Enter both email and password.", false); return null; }
  return { email, password };
}
$("loginBtn").onclick = async () => {
  const c = await credentials(); if (!c) return;
  const { error } = await supabase.auth.signInWithPassword(c);
  if (error) say($("authMsg"), error.message, false);
};
$("signupBtn").onclick = async () => {
  const c = await credentials(); if (!c) return;
  const { data, error } = await supabase.auth.signUp(c);
  if (error) say($("authMsg"), error.message, false);
  else if (!data.session) say($("authMsg"), "Check your inbox to confirm your email, then log in.");
};
$("logoutBtn").onclick = () => supabase.auth.signOut();

supabase.auth.onAuthStateChange((_e, session) => {
  $("authView").hidden = !!session;
  $("appView").hidden = !session;
  if (session) { $("userEmail").textContent = session.user.email; refresh(); }
  else { cards = []; decks = []; }
});

async function refresh() {
  try { [cards, decks] = await Promise.all([loadCards(), loadDecks()]); }
  catch (e) { say($("formMessage"), e.message, false); }
  renderAll();
}

// ---------- Filtering ----------
function filtered() {
  let pred;
  try { pred = parseQuery($("query").value); $("queryMsg").textContent = ""; }
  catch (e) { say($("queryMsg"), e.message, false); return []; }
  const pr = $("priorityFilter").value, lo = +$("minU").value, hi = +$("maxU").value;
  return cards.filter(c => pred(new Set(c.tags)) && (pr === "All" || c.priority === pr)
    && c.understanding >= lo && c.understanding <= hi);
}

// ---------- Render ----------
function renderTags() {
  const box = $("tagList"); box.replaceChildren();
  const counts = {};
  cards.forEach(c => c.tags.forEach(t => counts[t] = (counts[t] || 0) + 1));
  Object.keys(counts).sort().forEach(t => box.append(btn(`${t} (${counts[t]})`, () => {
    const q = $("query"); q.value = q.value.trim() ? `${q.value.trim()} AND ${t}` : t; renderAll();
  }, "tag")));
  if (!box.children.length) box.textContent = "No tags yet.";
}

function renderList() {
  const list = $("flashcardList"); list.replaceChildren();
  const shown = filtered();
  if (!shown.length) { list.textContent = "No flashcards match."; return; }
  shown.forEach(c => {
    const a = el("article", undefined, "flashcard");
    a.append(el("h3", c.question), el("p", `Answer: ${c.answer}`),
      el("p", `Tags: ${c.tags.join(", ") || "None"}`, "meta"),
      el("p", `Priority: ${c.priority} · Understanding: ${c.understanding}%`, "meta"));
    const row = el("div", undefined, "row");
    row.append(btn("Edit", () => startEdit(c), "ghost"), btn("Delete", async () => {
      if (!confirm("Delete this flashcard?")) return;
      try { await deleteCard(c.id); await refresh(); } catch (e) { say($("queryMsg"), e.message, false); }
    }, "ghost"));
    a.append(row); list.append(a);
  });
}

const GRADES = [["Again", 0], ["Hard", 33], ["Good", 66], ["Easy", 100]];

function pickCard(pool) {
  const w = c => ({ High: 3, Medium: 2, Low: 1 }[c.priority]) * (101 - c.understanding);
  let r = Math.random() * pool.reduce((s, c) => s + w(c), 0);
  for (const c of pool) { r -= w(c); if (r <= 0) return c; }
  return pool[0];
}

function renderStudy(nextCard = true) {
  const area = $("studyArea"); area.replaceChildren();
  const pool = filtered();
  if (!pool.length) { area.textContent = "No cards to study. Create one or loosen the filter."; return; }
  if (nextCard || !studyCard || !pool.includes(studyCard)) studyCard = pickCard(pool);
  const c = studyCard, box = el("div", undefined, "flashcard");
  const ans = el("p", c.answer); ans.hidden = true;
  const grades = el("div", undefined, "grades"); grades.hidden = true;
  GRADES.forEach(([label, v]) => grades.append(btn(label, async () => {
    try { await setUnderstanding(c.id, v); c.understanding = v; renderList(); renderStudy(true); }
    catch (e) { say($("formMessage"), e.message, false); }
  })));
  box.append(el("h3", c.question));
  if (c.hint) {
    const hint = el("p", `Hint: ${c.hint}`, "meta"); hint.hidden = true;
    box.append(hint, btn("Show hint", () => { hint.hidden = false; }, "ghost"));
  }
  box.append(ans, btn("Reveal answer", () => { ans.hidden = false; grades.hidden = false; }), grades);
  area.append(box);
}

function renderDecks() {
  const list = $("deckList"); list.replaceChildren();
  if (!decks.length) { list.textContent = "No saved decks yet. Set a filter above, then save it."; return; }
  decks.forEach(d => {
    const row = el("div", undefined, "deck");
    const info = el("div");
    info.append(el("strong", d.name), el("p", `${d.query || "all tags"} · ${d.priority} · understanding ${d.min_understanding}-${d.max_understanding}%`, "meta"));
    const actions = el("div", undefined, "row");
    actions.append(btn("Study", () => {
      $("query").value = d.query; $("priorityFilter").value = d.priority;
      $("minU").value = d.min_understanding; $("maxU").value = d.max_understanding;
      renderAll(); location.hash = "#study";
    }), btn("Delete", async () => {
      try { await deleteDeck(d.deck_id); await refresh(); } catch (e) { say($("queryMsg"), e.message, false); }
    }, "ghost"));
    row.append(info, actions); list.append(row);
  });
}

function renderAll() { renderTags(); renderList(); renderStudy(false); renderDecks(); }

// ---------- Form ----------
function startEdit(c) {
  editingId = c.id;
  $("question").value = c.question; $("answer").value = c.answer; $("hint").value = c.hint;
  $("tags").value = c.tags.join(", "); $("priority").value = c.priority;
  $("formTitle").textContent = "Edit Flashcard"; $("saveBtn").textContent = "Save changes";
  $("cancelEdit").hidden = false; location.hash = "#create";
}
function endEdit() {
  editingId = null; $("flashcardForm").reset();
  $("formTitle").textContent = "Create a Flashcard"; $("saveBtn").textContent = "+ Create Flashcard";
  $("cancelEdit").hidden = true;
}
$("cancelEdit").onclick = endEdit;

$("flashcardForm").onsubmit = async e => {
  e.preventDefault();
  const card = {
    question: $("question").value.trim(), answer: $("answer").value.trim(), hint: $("hint").value.trim(),
    tags: cleanTags($("tags").value), priority: $("priority").value
  };
  if (!card.question || !card.answer) return say($("formMessage"), "Question and answer are required.", false);
  try {
    const wasEdit = !!editingId;
    await saveCard(card, editingId); endEdit(); await refresh();
    say($("formMessage"), wasEdit ? "Flashcard updated." : "Flashcard created.");
  } catch (err) { say($("formMessage"), err.message, false); }
};

// ---------- Filters & decks ----------
["query", "priorityFilter", "minU", "maxU"].forEach(id => $(id).addEventListener("input", () => { renderList(); renderStudy(true); }));

$("saveDeckBtn").onclick = async () => {
  const name = $("deckName").value.trim();
  if (!name) return say($("queryMsg"), "Name the deck first.", false);
  try { parseQuery($("query").value); } catch (e) { return say($("queryMsg"), e.message, false); }
  try {
    await saveDeck({ name, query: $("query").value.trim(), priority: $("priorityFilter").value,
      min_understanding: +$("minU").value, max_understanding: +$("maxU").value });
    $("deckName").value = ""; await refresh(); say($("queryMsg"), "Deck saved.");
  } catch (e) { say($("queryMsg"), e.message, false); }
};
