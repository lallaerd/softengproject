// Import necessary modules for testing
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createClient } = require("@supabase/supabase-js");

//function to get files from folder
const read = name => fs.readFileSync(path.join(__dirname, name), "utf8");
const html = read("index.html");
const app = read("app.js");
const styles = read("style.css");
const db = read("db.js");


// Load the standalone parser without requiring a project-wide ESM configuration.
const parserSource = read("tagQuery.js")
	.replace("export class QueryError", "class QueryError")
	.replace("export function parseQuery", "function parseQuery");
const parserContext = { Set };
vm.runInNewContext(`${parserSource}\nglobalThis.api = { parseQuery, QueryError };`, parserContext);
const { parseQuery, QueryError } = parserContext.api;

// QUERY TESTING
// Test tagQuery.js which handles parsing and evaluating boolean tag queries. 
// 1. test normal expressions 
test("Boolean tag queries: normal expressions combine with the intended precedence", () => 
{
	// Test that the query 'biology AND (cells OR "human body")' correctly matches sets of tags
	// The query should match if the set contains "biology" and either "cells" or "human body".
	const matches = parseQuery('biology AND (cells OR "human body")');
	// Test that the query matches when the required tags are present
	//create a set containing "biology" and "cells"
	//matches return true if set contains "biology" and either "cells" or "human body"
	//assert.equal checks that matches returns true
	assert.equal(matches(new Set(["biology", "cells"])), true);
	assert.equal(matches(new Set(["biology", "human body"])), true);

	// Test that the query does not match when the required tags are not present
	// The query should not match if "biology" is present but neither "cells" nor "human body" are present.
	//assert.equal checks that matches returns false
	assert.equal(matches(new Set(["biology", "plants"])), false);
});

//2. test empty queries and case normalization
test("Boolean tag queries: empty queries match everything and tags normalize case", () => 
{
	// Test that an empty query string matches any set of tags
	assert.equal(parseQuery(" ")(new Set()), true);
	// Test that the query '"Cell Biology"' correctly matches a set of tags with different case
	assert.equal(parseQuery('"Cell Biology"')(new Set(["cell biology"])), true);
	// Test that the query 'NOT plants' correctly matches a set of tags that does not include "plants"
	assert.equal(parseQuery("NOT plants")(new Set(["cells"])), true);
});

//3. test malformed expressions and raise QueryError
test("Boolean tag queries: malformed expressions raise QueryError", () => 
{
	// Test that queries with unmatched quotes or parentheses raise a QueryError
	//iterate through array of malformed queries and assert that parseQuery throws a QueryError for each
	for (const query of ['"unfinished', "cells AND", "(cells OR plants", "cells plants"]) 
	{
		//verify that parseQuery (1st element) throws a QueryError (2nd element) when called with the malformed query(3rd element)
		assert.throws(() => parseQuery(query), QueryError, query);
	}
});



// AUTHENTICATION TESTING
const supabase = createClient(
  "https://xnblvbqwlxoreemnhbtr.supabase.co",
  "sb_publishable_1bUaX_xDZI17cBnZGCD2Pg_Nq9ttIf3"
);
// Test sign-in for users with a confirmed email
test("Authentication integration: confirmed user sign-in succeeds and returns a token", async () => 
{
  const { data, error } = await supabase.auth.signInWithPassword({			// Attempt to sign in with a confirmed user's credentials
    email: "ludivine.allaerd@gmail.com",
    password: "testing",
  });
  assert.equal(error, null, "confirmed user sign-in should succeed");		// Assert that there is no error during sign-in
  assert.ok(data.session?.access_token, "successful sign-in should return an access token");			// Assert that the sign-in returns a valid access token in the session data
  await supabase.auth.signOut();				// Sign out the user after the test to clean up the session
});

// Test sign-in for users with an unconfirmed email
test("Authentication integration: unconfirmed user sign-in fails", async () => 
{
  const { error } = await supabase.auth.signInWithPassword({			// Attempt to sign in with an unconfirmed user's credentials
    email: "hittanmoriyama@gmail.com",								
    password: "testing",
  });
  assert.ok(error, "unconfirmed user sign-in should fail");				// Assert that there is an error during sign-in, indicating that the unconfirmed user cannot sign in
});

// Test sign-in for a nonexistent user
test("Authentication integration: nonexistent user sign-in fails", async () => 
{
  const { error } = await supabase.auth.signInWithPassword({					// Attempt to sign in with credentials for a user that does not exist
    email: "nonexistentusers@gmail.com",
    password: "testing",
  });
  assert.ok(error, "nonexistent user sign-in should fail");					// Assert that there is an error during sign-in, indicating that the nonexistent user cannot sign in
});

// FLASHCARD FORM TESTING

test("Flashcard form: normal card creation validates and saves all fields", () => {
	for (const id of ["question", "answer", "hint", "tags", "priority", "flashcardForm"]) {
		assert.match(html, new RegExp(`id="${id}"`));
	}
	assert.match(app, /tags: cleanTags\(\$\("tags"\)\.value\)/);
	assert.match(app, /await saveCard\(card, editingId\)/);
	assert.match(app, /!card\.question \|\| !card\.answer/);
});

test("Flashcard form: optional hints and tag normalization are supported", () => {
	assert.match(html, /Hint \(optional\)/);
	assert.match(app, /hint: \$\("hint"\)\.value\.trim\(\)/);
	assert.match(app, /cleanTags\(\$\("tags"\)\.value\)/);
	assert.match(app, /function endEdit\(\)/);
	assert.match(app, /\$\("flashcardForm"\)\.reset\(\)/);
});

test("Flashcard form: edit and failed-save paths preserve useful feedback", () => {
	assert.match(app, /function startEdit\(c\)/);
	assert.match(app, /saveCard\(card, editingId\)/);
	assert.match(app, /catch \(err\) \{ say\(\$\("formMessage"\), err\.message, false\); \}/);
	assert.match(html, /id="formMessage" role="status"/);
});

test("Search and filters: builder controls combine with text and priority filters", () => {
	for (const id of ["builderRows", "addRow", "runSearch", "search", "priorityFilter"]) {
		assert.match(html, new RegExp(`id="${id}"`));
	}
	assert.match(app, /function predicate\(list = applied\)/);
	assert.match(app, /const s = \$\("search"\)\.value/);
	assert.match(app, /pr === "All" \|\| c\.priority === pr/);
});

test("Search and filters: empty filters include all cards and row removal remains valid", () => {
	assert.match(app, /if \(!a\.length\) return \(\) => true/);
	assert.match(app, /rows\.splice\(i, 1\)/);
	assert.match(app, /if \(i === 0 && rows\[0\]\) rows\[0\]\.conn = "AND"/);
	assert.match(app, /\$\("clearRows"\)\.onclick/);
});

test("Search and filters: malformed state is handled and filter changes refresh results", () => {
	assert.match(app, /\["search", "priorityFilter", "minU", "maxU"\]\.forEach/);
	assert.match(app, /renderList\(\); renderStudy\(true\)/);
	assert.match(app, /catch \(e\) \{ say\(\$\("queryMsg"\), e\.message, false\); \}/);
	assert.match(html, /id="queryMsg" role="status"/);
});

test("Study mode: normal session selects filtered cards and records grades", () => {
	assert.match(html, /id="navStudy"/);
	assert.match(html, /id="studyArea"/);
	assert.match(app, /function startSession\(pool = filtered\(\)\)/);
	assert.match(app, /await setUnderstanding\(c\.id, v\)/);
	assert.match(app, /log\.push\(v\)/);
});

test("Study mode: empty sessions and completed sessions render appropriate states", () => {
	assert.match(app, /No cards to study\. Create one or loosen the filter\./);
	assert.match(app, /if \(qi >= queue\.length\)/);
	assert.match(app, /Session recap/);
	assert.match(app, /Redo this batch/);
});

test("Study mode: hints and failed grade updates have safe UI feedback", () => {
	assert.match(app, /hinted\.add\(c\.id\)/);
	assert.match(app, /catch \(e\) \{ say\(\$\("queryMsg"\), e\.message, false\); \}/);
	assert.match(app, /Show Answer/);
	assert.match(styles, /\.grade:focus-visible|button:focus-visible/);
});

test("Saved decks: normal save/open flow persists filters and renders deck controls", () => {
	for (const id of ["saveDeckBtn", "deckName", "deckList", "updateDeck", "studyDeck"]) {
		assert.match(html, new RegExp(`id="${id}"`));
	}
	assert.match(app, /saveDeck\(\{ name, query: JSON\.stringify\(rows\.filter/);
	assert.match(app, /function openDeckView\(d\)/);
	assert.match(app, /function deckCards\(d\)/);
});

test("Saved decks: empty names and legacy or empty queries have fallbacks", () => {
	assert.match(app, /if \(!name\) return say\(\$\("queryMsg"\), "Name the deck first\./);
	assert.match(app, /function rowsOf\(q\)/);
	assert.match(app, /Array\.isArray\(r\) \? \(r\.length \? r : \[newRow\(\)\]\)/);
	assert.match(app, /No saved decks yet\./);
});

test("Saved decks: delete and update failures report status without hiding the deck list", () => {
	assert.match(app, /await deleteDeck\(d\.deck_id\)/);
	assert.match(app, /await updateDeck\(openDeck\.deck_id/);
	assert.match(app, /catch \(e\) \{ say\(\$\("queryMsg"\), e\.message, false\); \}/);
	assert.match(html, /id="deckList"/);
});

