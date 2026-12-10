# GuestRank

A website for hotels to rate their guests. University project built with Node.js, Express, SQLite and Bootstrap.

You can add, edit and delete every part of the data model: hotel branches, employees, customers, stays and reviews. Fields marked with * are required ("needs"); the rest are optional ("can").

## Run it

Requires Node.js 22+ (developed on Node 26).

```
npm install
npm run seed     # optional: sample data
npm start        # http://localhost:3000
```

The database is a single file at `data/app.db` (created automatically, not committed to git). Set `PORT` or `DB_FILE` to change the port or file location.

## AI tabs

Three tabs use a free language model that runs **locally** through [Ollama](https://ollama.com), so no data leaves your computer and there is no API key or cost:

- **Guest summary** – pick a guest and get a short profile written from all of their reviews.
- **Review helper** – type or speak rough notes and get a polished review comment to edit and copy.
- **Ask your data** – ask questions in plain English about branches, guests, employees and reviews.

Setup (once):

```
winget install Ollama.Ollama
ollama pull llama3.2:3b
ollama serve        # only if Ollama isn't already running in the background
```

If Ollama isn't running, each AI tab shows a banner saying so; the rest of the site works normally. Set `OLLAMA_URL` (default `http://localhost:11434`) or `OLLAMA_MODEL` (default `llama3.2:3b`) to change them. Passport IDs are never sent to the model.

A small 3B model on a laptop CPU answers in roughly 5–30 seconds and can make mistakes, especially on questions that need reasoning across many rows, so check important answers. A larger model gives better results if your machine can run it.

The microphone button next to the text boxes uses your browser's built-in speech recognition (Chrome, Edge or Safari). It is hidden where the browser doesn't support it.

## Test it

```
npm test                              # unit + API tests (the model is faked)
npx playwright install chromium       # first time only
npm run test:e2e                      # browser tests (Playwright)
```

## Rules the app enforces

- A customer's passport ID is unique.
- A stay's end date can't be before its start date.
- A review's stay must belong to the chosen customer and hotel branch, and the reviewing employee must work at that branch.
- Records that others depend on can't be deleted (for example a customer who still has stays); the app says what to remove first.
