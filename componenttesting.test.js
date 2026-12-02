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

// QUERY TESTING - FILTER ENGINE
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
//1.Test sign-in for users with a confirmed email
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

//2.Test sign-in for users with an unconfirmed email
test("Authentication integration: unconfirmed user sign-in fails", async () => 
{
  const { error } = await supabase.auth.signInWithPassword({			// Attempt to sign in with an unconfirmed user's credentials
    email: "hittanmoriyama@gmail.com",								
    password: "testing",
  });
  assert.ok(error, "unconfirmed user sign-in should fail");				// Assert that there is an error during sign-in, indicating that the unconfirmed user cannot sign in
});

//3.Test sign-in for a nonexistent user
test("Authentication integration: nonexistent user sign-in fails", async () => 
{
  const { error } = await supabase.auth.signInWithPassword({					// Attempt to sign in with credentials for a user that does not exist
    email: "nonexistentusers@gmail.com",
    password: "testing",
  });
  assert.ok(error, "nonexistent user sign-in should fail");					// Assert that there is an error during sign-in, indicating that the nonexistent user cannot sign in
});


// FLASHCARD TESTING
//1. Test creating a flashcard in the authenticated user's database.
test("Flashcard integration: create a card", async () => 
{
	const { error: signInError } = await supabase.auth.signInWithPassword({		// Attempt to sign in with a confirmed user's credentials
		email: "ludivine.allaerd@gmail.com",
		password: "testing",
	});
	assert.equal(signInError, null, "test user sign-in should succeed");

	let createdId = null;	// store the ID of the created 
	try {
		// Create a new flashcard in the database with specific question, answer, hint, priority, and understanding values
		const { data: inserted, error: insertError } = await supabase	
		.from("flashcards")
		.insert({
			question: "What is the worst-case time complexity of binary search on a sorted array of n elements?",
			answer: "O(log n), because each comparison halves the remaining search space.",
			hint: "Divide and conquer by splitting in half each step",
			priority: 3, // High
			understanding: 0,
		})
		.select("card_id, question, answer, hint, priority")	//select the card_id, question, answer, hint, and priority fields of the newly inserted flashcard
		.single();			// Retrieve the inserted flashcard data as a single object

		assert.equal(insertError, null);	// Assert that there is no error during the insertion of the flashcard
		assert.ok(inserted?.card_id);		// Assert that the inserted flashcard has a valid card_id, indicating successful creation
		createdId = inserted.card_id;		// Store the ID of the created flashcard for cleanup after the test
		assert.equal(						// Assert that the inserted flashcard's question matches the expected question
		inserted.question,
		"What is the worst-case time complexity of binary search on a sorted array of n elements?"
		);
		assert.equal(inserted.priority, 3);	// Assert that the inserted flashcard has the expected priority
	} finally {							// Clean up by deleting the created flashcard and signing out the user after the test	
		if (createdId) {
		await supabase.from("flashcards").delete().eq("card_id", createdId);
		}
		await supabase.auth.signOut();
	}
});

//2. Test editing a flashcard in the authenticated user's database.
test("Flashcard integration: edit a card", async () => 
{
	const { error: signInError } = await supabase.auth.signInWithPassword({
		email: "ludivine.allaerd@gmail.com",
		password: "testing",
	});
	assert.equal(signInError, null, "test user sign-in should succeed");

	let cardId = null;		// store the ID of the flashcard to be edited
  try {
    const { data: inserted, error: insertError } = await supabase		// Insert a new flashcard into the database with specific question, answer, hint, priority, and understanding values
      .from("flashcards")
      .insert({
        question: "What data structure uses FIFO ordering?",
        answer: "A stack",
        hint: "Think about waiting in line",
        priority: 2, // Medium
        understanding: 0,
      })
      .select("card_id")			//select the card_id field of the newly inserted flashcard
      .single();		// Retrieve the inserted flashcard data as a single object, specifically selecting the card_id field

    assert.equal(insertError, null);		// Assert that there is no error during the insertion of the flashcard
    cardId = inserted.card_id;				// Store the ID of the created flashcard for editing and cleanup after the test

    const { data: updated, error: updateError } = await supabase		// Update the flashcard in the database with new question, answer, and priority values based on the stored cardId
      .from("flashcards")
      .update({
        question: "What data structure uses FIFO (First-In, First-Out) ordering?",
        answer: "A queue (whereas a stack uses LIFO).",
        priority: 1, // Low
      })
      .eq("card_id", cardId)
      .select("card_id, question, answer, priority")
      .single();

    assert.equal(updateError, null);			// Assert that there is no error during the update of the flashcard
    assert.equal(								// Assert that the updated flashcard's question matches the expected updated question
      updated.question,
      "What data structure uses FIFO (First-In, First-Out) ordering?"
    );
    assert.equal(updated.answer, "A queue (whereas a stack uses LIFO).");			// Assert that the updated flashcard's answer matches the expected updated answer
    assert.equal(updated.priority, 1);												// Assert that the updated flashcard's priority matches the expected updated priority
  } finally {							// Clean up by deleting the created flashcard and signing out the user after the test
    if (cardId) {
      await supabase.from("flashcards").delete().eq("card_id", cardId);
    }
    await supabase.auth.signOut();
  }
});

//3. Test deleting a flashcard in the authenticated user's database.
test("Flashcard integration: delete a card", async () => {
	const { error: signInError } = await supabase.auth.signInWithPassword({
		email: "ludivine.allaerd@gmail.com",
		password: "testing",
	});
	assert.equal(signInError, null, "test user sign-in should succeed");

	let cardId;			// store the ID of the flashcard to be deleted
	const marker = `component-test-${Date.now()}-${Math.random().toString(36).slice(2)}`;			// Create a unique marker for the flashcard's question to ensure that the test operates on a distinct flashcard and avoids conflicts with existing data
	try {
		const { data: created, error: createError } = await supabase				// Insert a new flashcard into the database with a unique question (marker), answer, hint, priority, and understanding values
			.from("flashcards")
			.insert({ question: marker, answer: "Test answer", hint: "", priority: 2, understanding: 0 })
			.select("card_id")
			.single();
		assert.equal(createError, null, "card should be created for deletion");		// Assert that there is no error during the creation of the flashcard for deletion
		cardId = created.card_id;													// Store the ID of the created flashcard for deletion and cleanup after the test

		const { error: deleteError } = await supabase.from("flashcards").delete().eq("card_id", cardId);		// Delete the flashcard from the database based on the stored cardId
		assert.equal(deleteError, null, "card should be deleted");												// Assert that there is no error during the deletion of the flashcard
		const { data: deleted, error: verifyDeleteError } = await supabase				// Verify that the flashcard has been deleted by attempting to retrieve it from the database based on the stored cardId
			.from("flashcards")
			.select("card_id")
			.eq("card_id", cardId)
			.maybeSingle();				// Retrieve the deleted flashcard data as a single object, which should be null if the deletion was successful
		assert.equal(verifyDeleteError, null, "deletion should be verifiable");		// Assert that there is no error during the verification of the deletion
		assert.equal(deleted, null, "deleted card should no longer exist");			// Assert that the deleted flashcard no longer exists in the database, confirming successful deletion
		cardId = undefined;															// Set cardId to undefined to prevent the cleanup code from attempting to delete it again in the finally block
	} finally {
		if (cardId) await supabase.from("flashcards").delete().eq("card_id", cardId);		// Clean up by deleting the flashcard if it still exists (in case of test failure) and signing out the user after the test
		await supabase.auth.signOut();
	}
});

// DECK COMPONENT TESTING
//1. Test that a saved deck can be created and read back for the authenticated user.
test("Deck integration: create and retrieve a saved deck", async () => {
	const { error: signInError } = await supabase.auth.signInWithPassword({
		email: "ludivine.allaerd@gmail.com",
		password: "testing",
	});
	assert.equal(signInError, null, "test user sign-in should succeed");

	let deckId = null;
	const name = `component-test-deck-${Date.now()}-${Math.random().toString(36).slice(2)}`;
	try {
		const { data: created, error: createError } = await supabase
			.from("decks")
			.insert({
				name: "high priority deck",
				query: "[]",
				priority: "High",
				min_understanding: 0,
				max_understanding: 100,
			})
			.select("deck_id, name, query, priority, min_understanding, max_understanding")
			.single();

		assert.equal(createError, null, "deck should be created");
		deckId = created.deck_id;
		assert.ok(deckId, "created deck should have an ID");
		assert.equal(created.name, "high priority deck");
		assert.equal(created.query, "[]");

		const { data: retrieved, error: retrieveError } = await supabase
			.from("decks")
			.select("deck_id, name")
			.eq("deck_id", deckId)
			.single();
		assert.equal(retrieveError, null, "saved deck should be retrievable");
		assert.equal(retrieved.name, "high priority deck");
	} finally {
		if (deckId) await supabase.from("decks").delete().eq("deck_id", deckId);
		await supabase.auth.signOut();
	}
});

//2. Test that editing a saved deck persists its new filters.
test("Deck integration: update a saved deck", async () => {
	const { error: signInError } = await supabase.auth.signInWithPassword({
		email: "ludivine.allaerd@gmail.com",
		password: "testing",
	});
	assert.equal(signInError, null, "test user sign-in should succeed");

	let deckId = null;
	const name = `component-test-deck-${Date.now()}-${Math.random().toString(36).slice(2)}`;
	try {
		const { data: created, error: createError } = await supabase
			.from("decks")
			.insert({
				name: "low priority deck",
				query: "[]",
				priority: "low",
				min_understanding: 0,
				max_understanding: 100,
			})
			.select("deck_id")
			.single();
		assert.equal(createError, null, "deck should be created for editing");
		deckId = created.deck_id;

		const updatedFields = {
			name: "low priority deck-updated to high priority",
			query: JSON.stringify([{ conn: "AND", field: "Tags", op: "CONTAIN", value: "biology" }]),
			priority: "High",
			min_understanding: 25,
			max_understanding: 75,
		};
		const { data: updated, error: updateError } = await supabase
			.from("decks")
			.update(updatedFields)
			.eq("deck_id", deckId)
			.select("name, query, priority, min_understanding, max_understanding")
			.single();

		assert.equal(updateError, null, "deck should be updated");
		assert.deepEqual(updated, updatedFields);
	} finally {
		if (deckId) await supabase.from("decks").delete().eq("deck_id", deckId);
		await supabase.auth.signOut();
	}
});

//3. Test deleting a saved deck from the authenticated user's database.
test("Deck integration: delete a saved deck", async () => {
	const { error: signInError } = await supabase.auth.signInWithPassword({
		email: "ludivine.allaerd@gmail.com",
		password: "testing",
	});
	assert.equal(signInError, null, "test user sign-in should succeed");

	let deckId = null;
	const name = `component-test-deck-${Date.now()}-${Math.random().toString(36).slice(2)}`;
	try {
		const { data: created, error: createError } = await supabase
			.from("decks")
			.insert({
				name: "test deck for deletion",
				query: "[]",
				priority: "medium",
				min_understanding: 0,
				max_understanding: 100,
			})
			.select("deck_id")
			.single();
		assert.equal(createError, null, "deck should be created for deletion");
		deckId = created.deck_id;

		const { error: deleteError } = await supabase
			.from("decks")
			.delete()
			.eq("deck_id", deckId);
		assert.equal(deleteError, null, "deck should be deleted");

		const { data: deleted, error: verifyDeleteError } = await supabase
			.from("decks")
			.select("deck_id")
			.eq("deck_id", deckId)
			.maybeSingle();
		assert.equal(verifyDeleteError, null, "deletion should be verifiable");
		assert.equal(deleted, null, "deleted deck should no longer exist");
		deckId = null;
	} finally {
		if (deckId) await supabase.from("decks").delete().eq("deck_id", deckId);
		await supabase.auth.signOut();
	}
});

// STUDY COMPONENT TESTING
//1. Test that showing an answer and grading a card updates the session 
test("Study component: showing an answer and grading a card updates the session", () => 
{
	assert.match(html, /id="studyArea"/);		// Assert that the study area is present in the HTML
	assert.match(app, /const ans = el\("p", c\.answer, "answer"\); ans\.hidden = true;/);		// Assert that the answer element is initially hidden in the app code
	assert.match(app, /const show = btn\("Show Answer", \(\) => \{ ans\.hidden = false; grades\.hidden = false; show\.hidden = true; \}/);		// Assert that the "Show Answer" button reveals the answer and grading buttons when clicked
	assert.match(app, /await setUnderstanding\(c\.id, v\); c\.understanding = v; log\.push\(v\); if \(v <= 50\) focus\.push\(c\.id\); qi\+\+; renderList\(\); renderStudy\(false\);/);		// Assert that grading a card updates the understanding level, logs the grade, and updates the study session accordingly
});


//2. Test that the study and library components handle empty card lists
test("Study and library components handle empty card lists", () => 
{
	assert.match(html, /id="flashcardList"/);		// Assert that the flashcard list is present in the HTML
	assert.match(app, /if \(!shown\.length\) \{ list\.textContent = "No flashcards match\."; return; \}/);		// Assert that the library component displays a message when there are no flashcards to show
	assert.match(app, /if \(!queue\.length\) \{ area\.textContent = "No cards to study\. Create one or loosen the filter\."; return; \}/);		// Assert that the study component displays a message when there are no cards to study
	assert.match(app, /\["search", "priorityFilter", "minU", "maxU"\]\.forEach/);		// Assert that the form components iterate over the specified fields
});

//3. Test that the flashcard form component validates required fields and reports save errors
test("Flashcard form component validates required fields and reports save errors", () => 
{
	assert.match(html, /id="flashcardForm"/);		// Assert that the flashcard form is present in the HTML
	assert.match(app, /if \(!card\.question \|\| !card\.answer\) return say\(\$\("formMessage"\), "Question and answer are required\.", false\);/);		// Assert that the form validation checks for required question and answer fields and displays an error message if they are missing
	assert.match(app, /catch \(err\) \{ say\(\$\("formMessage"\), err\.message, false\); \}/);			// Assert that the form handles save errors by catching exceptions and displaying the error message in the formMessage element
});


