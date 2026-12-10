# CLAUDE.md

Ground rules for working in this project.

## Testing

- All code must have unit tests before it is committed to git.
- Run the full test suite before every commit, and commit only when every test passes.
- New features and bug fixes come with tests that cover them. A bug fix includes a test that fails without the fix.
- Never skip, disable or delete tests to make a commit go through.

## Browser verification

- The server must be running before every commit.
- After changing code, test the change yourself in a real browser before committing. Use Playwright (installed as a dev dependency; run `npx playwright install chromium` if the browser is missing). Drive the running site and confirm the behavior you changed works.
- Unit tests and browser verification are both required. Passing one does not replace the other.
- Stop any server you started once verification is done.
