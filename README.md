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

## Test it

```
npm test                              # unit + API tests
npx playwright install chromium       # first time only
npm run test:e2e                      # browser tests (Playwright)
```

## Rules the app enforces

- A customer's passport ID is unique.
- A stay's end date can't be before its start date.
- A review's stay must belong to the chosen customer and hotel branch, and the reviewing employee must work at that branch.
- Records that others depend on can't be deleted (for example a customer who still has stays); the app says what to remove first.
