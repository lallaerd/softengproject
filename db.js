//link to teh Supabase database using the public key and URL.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const supabase = createClient(
  "https://xnblvbqwlxoreemnhbtr.supabase.co",
  "sb_publishable_1bUaX_xDZI17cBnZGCD2Pg_Nq9ttIf3"
);

// Priority to Number and Number to Priority mappings
// mappings are used to convert between string representations of priority levels and their corresponding number values
const P2N = { High: 3, Medium: 2, Low: 1 };
const N2P = { 3: "High", 2: "Medium", 1: "Low" };

// function to check for errors in Supabase responses
// It throws an error if one exists, otherwise it returns the data.
const check = ({ error, data }) => { if (error) throw new Error(error.message); return data; };

// Function to clean and normalize tags
// takes a string of tags, splits them by commas, trims whitespace, 
// converts to lowercase, filters out empty strings, and returns a unique set of tags
// Example: "Tag1, tag2, TAG1" => ["tag1", "tag2"]
export const cleanTags = s => [...new Set(s.split(",").map(t => t.trim().toLowerCase()).filter(Boolean))];

// Function to load flashcards from the database
// It retrieves flashcards along with their associated tags, and maps the data into a more usable format
// The function returns an array of flashcard objects, 
// each containing the card's ID, question, answer, hint, priority, understanding level, and a sorted list of associated tags.
export async function loadCards() {
  const rows = check(await supabase.from("flashcards")
    .select("card_id, question, answer, hint, priority, understanding, card_tags(tags(name))"));
  return rows.map(r => ({
    id: r.card_id, question: r.question || "", answer: r.answer || "", hint: r.hint || "",
    priority: N2P[r.priority] || "Medium", understanding: r.understanding ?? 0,
    tags: r.card_tags.map(ct => ct.tags.name).sort()
  }));
}

// Function to set tags for a specific card
// It first deletes any existing tags for the card, then upserts the new tags into the "tags" table, 
// and finally associates the tags with the card in the "card_tags" table.
async function setTags(cardId, names) {
  check(await supabase.from("card_tags").delete().eq("card_id", cardId));
  if (!names.length) return;
  const tags = check(await supabase.from("tags")
    .upsert(names.map(name => ({ name })), { onConflict: "user_id,name" }).select("tag_id"));
  check(await supabase.from("card_tags").insert(tags.map(t => ({ card_id: cardId, tag_id: t.tag_id }))));
}

// Function to save a flashcard to the database
// If an ID is provided, it updates the existing card; otherwise, it inserts a new card.
// The function also handles setting the associated tags for the card.
export async function saveCard(c, id = null) {
  const row = { question: c.question, answer: c.answer, hint: c.hint, priority: P2N[c.priority] };
  if (id) check(await supabase.from("flashcards").update(row).eq("card_id", id));
  else id = check(await supabase.from("flashcards").insert({ ...row, understanding: 0 }).select("card_id").single()).card_id;
  await setTags(id, c.tags);
}

// Function to set the understanding level for a specific card
// It updates the "understanding" field in the "flashcards" table for the given card ID.
export const setUnderstanding = async (id, v) =>
  check(await supabase.from("flashcards").update({ understanding: v }).eq("card_id", id));

// Function to delete a flashcard from the database
// It removes the card from the "flashcards" table based on the provided card ID.
export const deleteCard = async id => check(await supabase.from("flashcards").delete().eq("card_id", id));

// Functions to manage decks in the database
// loadDecks retrieves all decks, saveDeck inserts a new deck, deleteDeck removes a deck by ID,
// and updateDeck updates the fields of an existing deck based on its ID.
export const loadDecks = async () => check(await supabase.from("decks").select("*").order("name"));

// Function to save a new deck to the database
// It inserts the provided deck object into the "decks" table and returns the result.
export const saveDeck = async d => check(await supabase.from("decks").insert(d));

// Function to delete a deck from the database
// It removes the deck from the "decks" table based on the provided deck ID.
export const deleteDeck = async id => check(await supabase.from("decks").delete().eq("deck_id", id));

// Function to update an existing deck in the database
// It updates the specified fields of the deck with the given ID in the "decks" table.
export const updateDeck = async (id, fields) => check(await supabase.from("decks").update(fields).eq("deck_id", id));
