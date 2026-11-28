import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const supabase = createClient(
  "https://xnblvbqwlxoreemnhbtr.supabase.co",
  "sb_publishable_1bUaX_xDZI17cBnZGCD2Pg_Nq9ttIf3"
);

const P2N = { High: 3, Medium: 2, Low: 1 };
const N2P = { 3: "High", 2: "Medium", 1: "Low" };
const check = ({ error, data }) => { if (error) throw new Error(error.message); return data; };

export const cleanTags = s => [...new Set(s.split(",").map(t => t.trim().toLowerCase()).filter(Boolean))];

export async function loadCards() {
  const rows = check(await supabase.from("flashcards")
    .select("card_id, question, answer, hint, priority, understanding, card_tags(tags(name))"));
  return rows.map(r => ({
    id: r.card_id, question: r.question || "", answer: r.answer || "", hint: r.hint || "",
    priority: N2P[r.priority] || "Medium", understanding: r.understanding ?? 0,
    tags: r.card_tags.map(ct => ct.tags.name).sort()
  }));
}

async function setTags(cardId, names) {
  check(await supabase.from("card_tags").delete().eq("card_id", cardId));
  if (!names.length) return;
  const tags = check(await supabase.from("tags")
    .upsert(names.map(name => ({ name })), { onConflict: "user_id,name" }).select("tag_id"));
  check(await supabase.from("card_tags").insert(tags.map(t => ({ card_id: cardId, tag_id: t.tag_id }))));
}

export async function saveCard(c, id = null) {
  const row = { question: c.question, answer: c.answer, hint: c.hint, priority: P2N[c.priority] };
  if (id) check(await supabase.from("flashcards").update(row).eq("card_id", id));
  else id = check(await supabase.from("flashcards").insert({ ...row, understanding: 0 }).select("card_id").single()).card_id;
  await setTags(id, c.tags);
}

export const setUnderstanding = async (id, v) =>
  check(await supabase.from("flashcards").update({ understanding: v }).eq("card_id", id));
export const deleteCard = async id => check(await supabase.from("flashcards").delete().eq("card_id", id));
export const loadDecks = async () => check(await supabase.from("decks").select("*").order("name"));
export const saveDeck = async d => check(await supabase.from("decks").insert(d));
export const deleteDeck = async id => check(await supabase.from("decks").delete().eq("deck_id", id));

export const updateDeck = async (id, fields) => check(await supabase.from("decks").update(fields).eq("deck_id", id));
