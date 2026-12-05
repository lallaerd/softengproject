import { supabase, loadCards, saveCard, setUnderstanding, deleteCard, loadDecks, saveDeck, deleteDeck, updateDeck, cleanTags } from "./db.js";

// ---------- DOM helpers ----------
const $ = id => document.getElementById(id);    // Function to get an element by its ID

const el = (tag, text, cls) =>                 // Function to create a new HTML element with optional text content and class
{ 
  const e = document.createElement(tag);       // Create a new HTML element with the specified tag
  if (text !== undefined)                      // If text is provided, set the text content of the element
    e.textContent = text; 
  if (cls)                                     // If a class is provided, set the class name of the element
    e.className = cls; 
  return e;                                    // Return the created element
};

// Function to create a button element with specified text, click handler, and optional class
const btn = (text, fn, cls) => 
{ 
  const b = el("button", text, cls);           // Create a new button element with the specified text and class
  b.type = "button"; b.onclick = fn;          // Set the button type to "button" and assign the click handler function
  return b;                                 // Return the created button element           
};

// Function to display a message in a specified DOM node with optional styling for success or error
const say = (node, text, ok = true) => 
{ 
  node.textContent = text;                  // Set the text content of the specified node to the provided message
  node.className = ok ? "ok" : "error";   // Set the class name of the node to "ok" for success or "error" for failure
};

// ---------- State ----------
// Global state variables to manage the application state
// cards: array of flashcard objects, decks: array of deck objects, editingId: ID of the card being edited (null if none),
// studyCard: the current card being studied, rows: array of filter rows, applied: array of applied filters,
// openDeck: the currently opened deck (null if none)
let cards = [], decks = [], editingId = null, studyCard = null;
let rows = [newRow()], applied = [], openDeck = null;

// ---------- AUTHENTICATION ----------

// Function to get user credentials from the login/signup form
async function credentials() 
{
  
  const email = $("email").value.trim();    // Get the email value from the input field and trim whitespace
  const password = $("password").value;     // Get the password value from the input field (no trimming for passwords)

  if (!email || !password) 
  { 
    say($("authMsg"), "Enter both email and password.", false); // If either email or password is missing, display an error message
    return null;    // and return null
  }
  return { email, password };   // Return an object containing the email and password if both are provided
}

// Event handler for the login button click event
$("loginBtn").onclick = async () => 
{
  const c = await credentials();  // Get the user credentials from the form
  if (!c)                         // If credentials are missing, return early
    return;
  const { error } = await supabase.auth.signInWithPassword(c);    // Attempt to sign in the user with the provided credentials
  if (error)                                                     // If there is an error during sign-in, 
    say($("authMsg"), error.message, false);                // Display the error message in the authMsg 
};

// Event handler for the signup button click event
$("signupBtn").onclick = async () => 
{
  const c = await credentials();  // Get the user credentials from the form
  if (!c)                         // If credentials are missing, return early
    return;
  const { data, error } = await supabase.auth.signUp(c);  // Attempt to sign up the user with the provided credentials
  if (error)                                              // If there is an error during sign-up
    say($("authMsg"), error.message, false);              // Display the error message in the authMsg
  else if (!data.session)                               // If the sign-up is successful but the session is not yet established (user needs to confirm email)
    say($("authMsg"), "Check your inbox to confirm your email, then log in.");   // Display a message prompting the user to confirm their email
};

// Event handler for the logout button click event
$("logoutBtn").onclick = () => supabase.auth.signOut();   // Call the signOut method from Supabase to log the user out when the logout button is clicked

// Event listener for authentication state changes
supabase.auth.onAuthStateChange((_e, session) => 
{
  $("authView").hidden = !!session;   // Show or hide the authentication view based on whether a session exists
  $("appView").hidden = !session;     // Show or hide the main application view based on whether a session exists
  if (session)                        // If a session exists (user is logged in), display the user's email and refresh the application state
  { 
    $("userEmail").textContent = session.user.email; refresh();       // Call the refresh function to load cards and decks for the logged-in user
  }
  else 
    { cards = []; decks = []; }   // If no session exists (user is logged out), clear the cards and decks arrays to reset the application state
});

// Function to refresh the application state by loading cards and decks from the database
async function refresh() 
{
  try // Attempt to load cards and decks from the database
  {
     [cards, decks] = await Promise.all([loadCards(), loadDecks()]); // Load cards and decks concurrently from the database using Promise.all for efficiency
  }
  catch (e) // If an error occurs during the loading process, display the error message in the queryMsg element with an error style
  { 
    say($("queryMsg"), e.message, false); // Display the error message in queryMsg 

  if (openDeck)       // If a deck is currently open, attempt to find it in the newly loaded decks array
    openDeck = decks.find(x => x.deck_id === openDeck.deck_id) || null; // If the deck is not found (it may have been deleted), set openDeck to null
  
    renderAll();  // Call the renderAll function to update the UI with the newly loaded cards and decks
  }
}

// ---------- Filtering ----------
function filtered() {
  const pred = predicate();
  const s = $("search").value.trim().toLowerCase(), pr = $("priorityFilter").value, lo = +$("minU").value, hi = +$("maxU").value;
  return cards.filter(c => pred(c) && (!s || (c.question + " " + c.answer + " " + c.hint + " " + c.tags.join(" ")).toLowerCase().includes(s)) && (pr === "All" || c.priority === pr)
    && c.understanding >= lo && c.understanding <= hi);
}

// ---------- Render ----------
function setTag(t) {
  rows = [t ? { ...newRow(), value: t } : newRow()];
  applied = t ? [{ ...rows[0] }] : [];
  renderBuilder(); renderAll();
}
const only = t => { const a = active(); return a.length === 1 && a[0].field === "Tags" && a[0].value.trim().toLowerCase() === t; };

function renderTags() {
  const counts = {};
  cards.forEach(c => c.tags.forEach(t => counts[t] = (counts[t] || 0) + 1));
  const names = Object.keys(counts).sort();
  const chips = $("chips");
  $("tagOptions").replaceChildren(...names.map(n => { const o = el("option"); o.value = n; return o; }));
  chips.replaceChildren();
  chips.append(btn("All", () => setTag(""), "pill" + (!active().length ? " active" : "")));
  names.forEach(t => {
    chips.append(btn(t, () => setTag(t), "pill" + (only(t) ? " active" : "")));
  });
}

function renderList() {
  const list = $("flashcardList"); list.replaceChildren();
  const shown = filtered();
  $("cardCount").textContent = `${shown.length} Flashcards`;
  if (!shown.length) { list.textContent = "No flashcards match."; return; }
  shown.forEach(c => {
    const a = el("article", undefined, "flashcard p-" + c.priority.toLowerCase());
    const tags = el("div"); c.tags.forEach(t => tags.append(el("span", t, "chip")));
    const acts = el("div", undefined, "actions");
    acts.append(btn("Edit", () => startEdit(c), "small"), btn("Delete", async () => {
      if (!confirm("Delete this flashcard?")) return;
      try { await deleteCard(c.id); await refresh(); } catch (e) { say($("queryMsg"), e.message, false); }
    }, "small danger"));
    const LIM = 140, long = c.answer.length > LIM, cut = () => c.answer.slice(0, LIM).trimEnd() + "…";
    const ans = el("p", long ? cut() : c.answer);
    const more = long ? btn("Show more", () => {
      const open = more.textContent === "Show less";
      ans.textContent = open ? cut() : c.answer; more.textContent = open ? "Show more" : "Show less";
    }, "link") : null;
    a.append(el("h3", c.question), ans, ...(more ? [more] : []), tags,
      el("p", `${c.priority} priority · ${c.understanding}% understood`, "meta"), acts);
    list.append(a);
  });
}



function pickCard(pool) {
  const w = c => ({ High: 3, Medium: 2, Low: 1 }[c.priority]) * (101 - c.understanding);
  let r = Math.random() * pool.reduce((s, c) => s + w(c), 0);
  for (const c of pool) { r -= w(c); if (r <= 0) return c; }
  return pool[0];
}

const GRADES = [
  ["Do not know", 0, '<path d="M6 6l12 12M18 6L6 18"/>'],
  ["Needed a hint", 25, '<path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.1-1.5 2.4M12 18h.01"/>'],
  ["Took some time", 50, '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'],
  ["Good", 75, '<circle cx="12" cy="12" r="8"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>'],
  ["Known", 100, '<path d="M5 12.5l4.5 4.5L19 7.5"/>']
];
const icon = p => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
let queue = [], qi = 0, log = [], hinted = new Set(), focus = [];

function startSession(pool = filtered()) {
  const rem = [...pool]; queue = []; qi = 0; log = []; hinted = new Set(); focus = [];
  while (rem.length) { const c = pickCard(rem); queue.push(c.id); rem.splice(rem.indexOf(c), 1); }
}

function renderStudy(reset = false) {
  const area = $("studyArea"); area.replaceChildren();
  const ids = new Set(cards.map(c => c.id));
  if (reset || !queue.length || queue.some(id => !ids.has(id))) startSession();
  if (!queue.length) { area.textContent = "No cards to study. Create one or loosen the filter."; return; }
  if (qi >= queue.length) {
    const box = el("div", undefined, "studycard"), stats = el("div", undefined, "rstats");
    [["Cards answered", log.length], ["Hints used", hinted.size], ["Not known", log.filter(v => v === 0).length]].forEach(([l, n]) => {
      const st = el("div", undefined, "rstat"); st.append(el("strong", String(n)), el("span", l)); stats.append(st);
    });
    const split = GRADES.slice(1).map(([l, v]) => `${l}: ${log.filter(x => x === v).length}`).join(" · ");
    const row = el("div", undefined, "row"); row.style.justifyContent = "center";
    const byId = ids => ids.map(id => cards.find(c => c.id === id)).filter(Boolean);
    row.append(btn("Redo this batch", () => { startSession(queue.map(id => cards.find(c => c.id === id)).filter(Boolean)); renderStudy(false); }),
      ...(focus.length ? [btn(`Focus redo (${focus.length})`, () => { startSession(byId(focus)); renderStudy(false); })] : []),
      btn("Exit", () => $("navLibrary").click(), "ghost"));
    box.append(el("h2", "Session recap"), stats, el("p", split, "meta"), row);
    area.append(box);
    return;
  }
  const c = cards.find(x => x.id === queue[qi]);
  const wrap = el("div", undefined, "study"), card = el("div", undefined, "studycard p-" + c.priority.toLowerCase());
  const ans = el("p", c.answer, "answer"); ans.hidden = true;
  const grades = el("div", undefined, "grades"); grades.hidden = true;
  GRADES.forEach(([label, v, shape], i) => {
    const b = el("button", undefined, "grade g" + i); b.type = "button";
    const gi = el("span", undefined, "gi"); gi.innerHTML = icon(shape);
    b.append(gi, el("span", label));
    b.onclick = async () => {
      try { await setUnderstanding(c.id, v); c.understanding = v; log.push(v); if (v <= 50) focus.push(c.id); qi++; renderList(); renderStudy(false); }
      catch (e) { say($("queryMsg"), e.message, false); }
    };
    grades.append(b);
  });
  const show = btn("Show Answer", () => { ans.hidden = false; grades.hidden = false; show.hidden = true; }, "ghost");
  card.append(el("h2", c.question), el("p", c.tags.join(", ") || "No tags", "meta"), show, ans, grades);

  const side = el("aside", undefined, "hintbox");
  side.append(el("h3", "Hint"));
  if (c.hint) {
    const hint = el("p", c.hint); hint.hidden = true;
    const hb = btn("Show hint", () => { hint.hidden = false; hb.hidden = true; hinted.add(c.id); }, "ghost");
    side.append(hint, hb);
  } else side.append(el("p", "No hint for this card.", "meta"));
  wrap.append(card, side);

  const prog = el("div", undefined, "progress"), bar = el("div");
  bar.style.width = ((qi + 1) / queue.length * 100) + "%"; prog.append(bar);
  area.append(wrap, el("p", `Card ${qi + 1} / ${queue.length}`, "meta center"), prog);
}

function renderDecks() {
  const list = $("deckList"); list.replaceChildren();
  if (!decks.length) { list.textContent = "No saved decks yet. Set a filter above, then save it."; return; }
  decks.forEach(d => {
    const row = el("div", undefined, "deck");
    const info = el("div");
    info.append(el("strong", d.name), el("p", `${deckCards(d).length} cards · ${deckText(d.query)} · ${d.priority} · understanding ${d.min_understanding}-${d.max_understanding}%`, "meta"));
    info.onclick = () => openDeckView(d); info.style.cursor = "pointer";
    const actions = el("div", undefined, "row");
    actions.append(btn("Open", () => openDeckView(d), "ghost"), btn("Study", () => {
      openDeck = null;
      loadRows(d.query); $("priorityFilter").value = d.priority;
      $("minU").value = d.min_understanding; $("maxU").value = d.max_understanding;
      renderAll(); showView("study");
    }), btn("Delete", async () => {
      try { await deleteDeck(d.deck_id); await refresh(); } catch (e) { say($("queryMsg"), e.message, false); }
    }, "ghost"));
    row.append(info, actions); list.append(row);
  });
}

function renderSideDecks() {
  const side = $("deckSide"); side.replaceChildren();
  if (!decks.length) { side.append(el("p", "No saved decks yet.", "meta")); return; }
  decks.forEach(d => side.append(btn(`${d.name} (${deckCards(d).length})`, () => openDeckView(d),
    "nav" + (openDeck && openDeck.deck_id === d.deck_id ? " active" : ""))));
}

function renderAll() { renderSideDecks(); $("deckBanner").hidden = !openDeck; $("queryText").textContent = describe(applied); renderTags(); renderList(); renderStudy(false); renderDecks(); }

// ---------- Form ----------
function startEdit(c) {
  editingId = c.id;
  $("question").value = c.question; $("answer").value = c.answer; $("hint").value = c.hint;
  $("tags").value = c.tags.join(", "); $("priority").value = c.priority;
  $("formTitle").textContent = "Edit Flashcard"; $("saveBtn").textContent = "Save changes";
  $("cardDialog").showModal(); updateCounts();
}
function endEdit() {
  editingId = null; $("flashcardForm").reset();
  $("formTitle").textContent = "Create a Flashcard"; $("saveBtn").textContent = "+ Create Flashcard";
  if ($("cardDialog").open) $("cardDialog").close();
  updateCounts();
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
    say($("queryMsg"), wasEdit ? "Flashcard updated." : "Flashcard created.");
  } catch (err) { say($("formMessage"), err.message, false); }
};

// ---------- Filters & decks ----------
["search", "priorityFilter", "minU", "maxU"].forEach(id => $(id).addEventListener("input", () => { renderList(); renderStudy(true); }));

$("saveDeckBtn").onclick = async () => {
  const name = $("deckName").value.trim();
  if (!name) return say($("queryMsg"), "Name the deck first.", false);
  try {
    await saveDeck({ name, query: JSON.stringify(rows.filter(r => r.value.trim())), priority: $("priorityFilter").value,
      min_understanding: +$("minU").value, max_understanding: +$("maxU").value });
    $("deckName").value = ""; await refresh(); say($("queryMsg"), "Deck saved.");
  } catch (e) { say($("queryMsg"), e.message, false); }
};

// ---------- Navigation ----------
function showView(name) {
  ["library", "study", "decks"].forEach(v => {
    const cap = v[0].toUpperCase() + v.slice(1);
    $("view" + cap).hidden = v !== name;
    $("nav" + cap).classList.toggle("active", v === name);
  });
}
$("navLibrary").onclick = () => { openDeck = null; rows = [newRow()]; applied = []; renderBuilder(); $("search").value = ""; renderAll(); showView("library"); };
$("navStudy").onclick = () => { renderStudy(true); showView("study"); };
$("navDecks").onclick = () => showView("decks");
$("newBtn").onclick = () => { endEdit(); $("cardDialog").showModal(); };
$("cardDialog").addEventListener("close", endEdit);

// ---------- Boolean builder ----------
function newRow(conn = "AND") { return { conn, field: "Tags", op: "CONTAIN", value: "" }; }
const active = () => applied.filter(r => r.value.trim());
const TEXT = { Title: "question", Answer: "answer", Hint: "hint" }, FIELD_LABEL = { Title: "Question" };
const vals = r => r.value.split(",").map(v => v.trim().toLowerCase()).filter(Boolean);

function rowTest(r) {
  if (r.field !== "Tags") { const v = r.value.trim().toLowerCase(), k = TEXT[r.field]; return c => c[k].toLowerCase().includes(v); }
  const v = vals(r);
  return r.op === "CONTAIN ANY OF" ? c => v.some(t => c.tags.includes(t)) : c => v.every(t => c.tags.includes(t));
}
function predicate(list = applied) {
  const a = list.filter(r => r.value.trim()); if (!a.length) return () => true;
  const fs = a.map(rowTest);
  const first = c => a[0].conn === "AND NOT" ? !fs[0](c) : fs[0](c);
  return c => fs.slice(1).reduce((acc, f, i) => {
    const v = f(c), k = a[i + 1].conn;
    return k === "OR" ? acc || v : k === "AND NOT" ? acc && !v : acc && v;
  }, first(c));
}
function describe(list) {
  const a = list.filter(r => r.value.trim());
  return a.reduce((out, r, i) => {
    const t = r.field !== "Tags" ? `(${FIELD_LABEL[r.field] || r.field}: "${r.value.trim()}")`
      : `(Tags: ${vals(r).map(v => `"${v}"`).join(r.op === "CONTAIN ANY OF" ? " OR " : " AND ")})`;
    return i === 0 ? (r.conn === "AND NOT" ? `NOT ${t}` : t) : `${i > 1 ? `(${out})` : out} ${r.conn} ${t}`;
  }, "") || "all cards";
}
function deckText(q) { try { const r = JSON.parse(q); if (Array.isArray(r)) return describe(r); } catch {} return q || "all cards"; }
function rowsOf(q) {
  let r; try { r = JSON.parse(q); } catch {}
  return Array.isArray(r) ? (r.length ? r : [newRow()]) : [{ ...newRow(), value: q || "" }];
}
function loadRows(q) { rows = rowsOf(q); applied = rows.map(x => ({ ...x })); renderBuilder(); }
function deckCards(d) {
  const p = predicate(rowsOf(d.query));
  return cards.filter(c => p(c) && (d.priority === "All" || c.priority === d.priority)
    && c.understanding >= d.min_understanding && c.understanding <= d.max_understanding);
}

function opt(select, items, cur) {
  items.forEach(i => { const [v, l] = Array.isArray(i) ? i : [i, i]; const o = el("option", l); o.value = v; o.selected = v === cur; select.append(o); });
  return select;
}
function renderBuilder() {
  const box = $("builderRows"); box.replaceChildren();
  rows.forEach((r, i) => {
    const row = el("div", undefined, "brow");
    const conn = opt(el("select"), i ? ["AND", "OR", "AND NOT"] : [["AND", "Match"], ["AND NOT", "NOT"]], r.conn);
    const field = opt(el("select"), [["Tags", "Tags"], ["Title", "Question"], ["Answer", "Answer"], ["Hint", "Hint"]], r.field);
    const op = opt(el("select"), r.field === "Tags" ? ["CONTAIN", "CONTAIN ANY OF", "CONTAIN ALL OF"] : ["CONTAIN"], r.op);
    const val = el("input"); val.value = r.value;
    val.placeholder = r.field === "Tags" ? "tags, separated by commas" : "text in the " + (FIELD_LABEL[r.field] || r.field).toLowerCase();
    if (r.field === "Tags") val.setAttribute("list", "tagOptions");
    conn.onchange = () => r.conn = conn.value;
    field.onchange = () => { r.field = field.value; r.op = "CONTAIN"; renderBuilder(); };
    op.onchange = () => r.op = op.value;
    val.oninput = () => r.value = val.value;
    val.onkeydown = e => { if (e.key === "Enter") $("runSearch").click(); };
    row.append(conn, field, op, val);
    if (rows.length > 1) row.append(btn("×", () => { rows.splice(i, 1); if (i === 0 && rows[0]) rows[0].conn = "AND"; renderBuilder(); }, "small"));
    box.append(row);
  });
}
$("addRow").onclick = () => { rows.push(newRow()); renderBuilder(); };
$("clearRows").onclick = () => { rows = [newRow()]; applied = []; renderBuilder(); renderAll(); };
$("runSearch").onclick = () => { applied = rows.map(r => ({ ...r })); renderAll(); };
renderBuilder();

// ---------- Character counters ----------
function updateCounts() {
  document.querySelectorAll("[data-for]").forEach(s => {
    const f = $(s.dataset.for); s.textContent = `${f.value.length} / ${f.maxLength}`;
  });
}
["question", "answer", "hint"].forEach(id => $(id).addEventListener("input", updateCounts));
updateCounts();

// ---------- Open and edit a saved deck ----------
function openDeckView(d) {
  openDeck = d; loadRows(d.query);
  $("priorityFilter").value = d.priority; $("minU").value = d.min_understanding; $("maxU").value = d.max_understanding;
  $("search").value = ""; $("deckTitle").value = d.name;
  document.querySelector(".adv").open = true;
  renderAll(); showView("library");
}
$("updateDeck").onclick = async () => {
  const name = $("deckTitle").value.trim();
  if (!name) return say($("queryMsg"), "Name the deck first.", false);
  applied = rows.map(r => ({ ...r }));
  try {
    await updateDeck(openDeck.deck_id, { name, query: JSON.stringify(rows.filter(r => r.value.trim())),
      priority: $("priorityFilter").value, min_understanding: +$("minU").value, max_understanding: +$("maxU").value });
    await refresh(); say($("queryMsg"), "Deck updated.");
  } catch (e) { say($("queryMsg"), e.message, false); }
};
$("studyDeck").onclick = () => { applied = rows.map(r => ({ ...r })); renderAll(); renderStudy(true); showView("study"); };
$("closeDeck").onclick = () => {
  openDeck = null; rows = [newRow()]; applied = []; renderBuilder();
  $("priorityFilter").value = "All"; $("minU").value = 0; $("maxU").value = 100; $("search").value = "";
  renderAll(); showView("decks");
};
