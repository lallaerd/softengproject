
# FlashFocus

## Project Overview
FlashFocus is a web-based flashcard application that helps students organize study materials and create customized study sessions based on tags, priority, and understanding levels.

## Team Members
- Ludivine Allaerd
- Parth Raj Satyal

## Course
Software Engineering – CSCI 5801
Youngstown State University – Fall 2026

## Major Features
- User registration, login, and logout
- Create, edit, and delete flashcards
- Tag-based flashcard organization
- Boolean search using AND, OR, and NOT
- Priority and understanding filters
- Custom saved decks
- Weighted study sessions
- Answer and hint reveal
- Five-level recall rating
- Study session recap
- Focus redo and full batch redo
- Cloud database storage

## Technologies Used
- HTML
- CSS
- JavaScript
- Supabase Authentication
- PostgreSQL
- Node.js for testing

## Installation

Requirements:
- Git
- Node.js
- Modern web browser
- Internet connection

Clone the repository:

```bash
git clone -b Prototype https://github.com/lallaerd/softengproject.git
cd softengproject
```

## Running the Application

Start a local web server:

```bash
npx live-server --port=5500
```

Open the following URL in your browser:

http://localhost:5500/index.html

Alternatively, open the project in Visual Studio Code and use the Live Server extension.

Create an account, confirm your email, and log in to start using FlashFocus.

## Running Component Tests

```bash
node --test componenttesting.test.js
```

The tests cover Boolean queries, authentication, flashcard operations, saved deck operations, study mode, and input validation.

Live integration tests require access to the configured Supabase service and any test credentials or dependencies required by the test file.

## Project Files

- index.html - Application interface
- style.css - Application styling
- app.js - Application logic
- db.js - Supabase database operations
- tagQuery.js - Boolean query processing
- componenttesting.test.js - Component tests

## Known Limitations
- Internet access is required.
- The application depends on Supabase availability.
- Offline study mode is not supported.


## Final Code Release

Repository:
https://github.com/lallaerd/softengproject

Final branch: Prototype


## Required Testing Dependency

Install the Supabase JavaScript package before running tests:

```bash
npm install @supabase/supabase-js
```

For Windows PowerShell, if npm is blocked:

```powershell
npm.cmd install @supabase/supabase-js
```

Run the component tests:

```bash
node --test componenttesting.test.js
```

## Final Verification Results

### Automated Component Testing
- Total tests: 15
- Passed: 15
- Failed: 0

### Manual System Testing
- Total tests: 11
- Passed: 11
- Failed: 0
- Cross-account data isolation: Passed

### Overall Testing Results
- Total tests: 26
- Passed: 26
- Failed: 0
