// Browser tests for the three AI tabs. A fake model keeps them fast and free;
// the prompts it receives are checked too. Run with: npm run test:e2e
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { openDb } = require('../../server/db');
const { createApp } = require('../../server/app');
const { seed } = require('../../server/seed');
const { AiError } = require('../../server/ai');

let server, browser, page, base, db;
let down = false;
const prompts = [];

const fakeAi = {
  model: 'fake-model',
  status: async () => (down
    ? { available: false, model: 'fake-model', reason: 'Cannot reach Ollama. Start it with "ollama serve".' }
    : { available: true, model: 'fake-model' }),
  chat: async (messages) => {
    prompts.push(messages);
    if (down) throw new AiError('Cannot reach the AI model. Make sure Ollama is running (run "ollama serve").', 503);
    return `FAKE: ${messages.at(-1).content.replace(/\s+/g, ' ').slice(0, 90)}`;
  },
};

test.before(async () => {
  db = openDb(':memory:');
  seed(db);
  server = await new Promise((resolve) => { const s = createApp(db, { ai: fakeAi }).listen(0, () => resolve(s)); });
  base = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();
  // Stub speech recognition: "hears" a fixed phrase as soon as it starts.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    const Fake = class {
      start() { setTimeout(() => { this.onresult({ results: [[{ transcript: 'spoken words' }]] }); this.onend(); }, 20); }
      stop() { this.onend && this.onend(); }
    };
    // Chromium may expose either name; stub both so the stub always wins.
    window.SpeechRecognition = Fake;
    window.webkitSpeechRecognition = Fake;
  });
  page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => { throw e; });
});

test.after(async () => {
  await browser.close();
  await new Promise((r) => server.close(r));
});

const go = async (key) => { await page.goto('about:blank'); await page.goto(`${base}/#/${key}`); await page.waitForSelector('h1'); };

test('three separate AI tabs are in the navigation', async () => {
  await page.goto(base);
  await page.waitForSelector('#avg-rating');
  for (const [href, text] of [['#/ai-summary', 'Guest summary'], ['#/ai-draft', 'Review helper'], ['#/ai-ask', 'Ask your data']]) {
    assert.match(await page.locator(`[data-nav="${href}"]`).textContent(), new RegExp(text));
  }
  await page.click('[data-nav="#/ai-draft"]');
  await page.waitForSelector('#draft-notes');
  assert.ok(await page.locator('[data-nav="#/ai-draft"].active').count());
  assert.match(await page.textContent('h1'), /Review helper/);
});

test('nav fits on one row, with no wrapped labels, at common desktop widths', async () => {
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('about:blank');
    await page.goto(base);
    await page.waitForSelector('#nav-links .nav-link');
    const boxes = await page.$$eval('#nav-links .nav-link', (els) => els.map((e) => e.getBoundingClientRect()));
    assert.equal(boxes.length, 9);
    assert.equal(new Set(boxes.map((b) => Math.round(b.top))).size, 1, `one row at ${width}px`);
    assert.ok(boxes.every((b) => b.height < 45), `no wrapped labels at ${width}px`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `no sideways scroll at ${width}px`);
  }
  // Narrower windows collapse into the hamburger menu instead of squeezing.
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto('about:blank');
  await page.goto(base);
  await page.waitForSelector('.navbar-toggler');
  assert.ok(await page.locator('.navbar-toggler').isVisible());
  await page.setViewportSize({ width: 1280, height: 800 });
});

test('guest summary: pick a customer, see stats, AI text and source reviews', async () => {
  await go('ai-summary');
  await page.waitForSelector('#ai-status >> text=Runs locally');
  await page.click('#ai-go'); // nothing selected yet
  assert.equal((await page.textContent('#ai-error')).trim(), 'Customer is required');

  await page.selectOption('#ai-customer', { label: 'Tom Becker (P1004)' });
  await page.click('#ai-go');
  await page.waitForSelector('#ai-summary-text');
  assert.match(await page.textContent('#ai-summary-text'), /^FAKE:/);
  assert.equal((await page.textContent('#chip-count')).trim(), '1');
  assert.match(await page.textContent('#chip-average'), /2/);
  assert.match(await page.textContent('#ai-result'), /Noise complaints from neighbouring rooms/);
  assert.match(await page.textContent('#ai-result'), /AI-generated/);
  // The prompt included the comment but not the passport number.
  const sent = prompts.at(-1).map((m) => m.content).join('\n');
  assert.match(sent, /Noise complaints/);
  assert.doesNotMatch(sent, /P1004/);
  assert.equal(await page.locator('#ai-go').isEnabled(), true);
});

test('guest summary: customer without reviews shows a friendly message', async () => {
  db.prepare("INSERT INTO customer (name, passport_id) VALUES ('Nina New', 'PNEW')").run();
  await go('ai-summary');
  await page.selectOption('#ai-customer', { label: 'Nina New (PNEW)' });
  await page.click('#ai-go');
  await page.waitForSelector('#ai-error');
  assert.match(await page.textContent('#ai-error'), /no reviews yet/);
});

test('review helper: needs notes, then drafts an editable comment', async () => {
  await go('ai-draft');
  await page.click('#ai-go');
  assert.equal((await page.textContent('#ai-error')).trim(), 'Notes is required');

  await page.click('.star-input button[data-value="4"]');
  assert.equal(await page.locator('.star-input button.on').count(), 4);
  await page.fill('#draft-notes', 'tidy room, left on time');
  await page.click('#ai-go');
  await page.waitForSelector('#draft-out');
  assert.match(await page.inputValue('#draft-out'), /tidy room, left on time/);
  const sent = prompts.at(-1).at(-1).content;
  assert.match(sent, /4 out of 5/);
  // The button goes back to normal after loading (label and icon intact).
  assert.equal((await page.textContent('#ai-go')).trim(), 'Draft review');
  assert.equal(await page.locator('#ai-go i.bi-magic').count(), 1);

  await page.fill('#draft-out', 'My edited version');
  assert.equal(await page.inputValue('#draft-out'), 'My edited version');
  // Clicking the same star again clears the rating.
  await page.click('.star-input button[data-value="4"]');
  assert.equal(await page.locator('.star-input button.on').count(), 0);
});

test('ask your data: examples, typed questions, follow-ups and clearing', async () => {
  await go('ai-ask');
  assert.ok(await page.locator('#chat-empty').count());
  await page.click('.example-q >> nth=0');
  await page.waitForSelector('.chat-bubble.assistant:not(.pending)');
  assert.equal(await page.locator('.chat-bubble.user').count(), 1);
  assert.match(await page.textContent('.chat-bubble.assistant'), /^FAKE:/);
  assert.equal(await page.locator('#chat-empty').count(), 0);
  // The data snapshot went to the model, without passport numbers.
  const system = prompts.at(-1)[0].content;
  assert.match(system, /Alpine Lodge \(Zurich\)/);
  assert.doesNotMatch(system, /P100\d/);

  await page.fill('#ask-input', 'And which guest is worst?');
  await page.press('#ask-input', 'Enter');
  await page.waitForFunction(() => document.querySelectorAll('.chat-bubble.assistant:not(.pending)').length === 2);
  assert.equal(await page.inputValue('#ask-input'), '');
  // Follow-up carries the earlier turns.
  assert.deepEqual(prompts.at(-1).slice(1, 3).map((m) => m.role), ['user', 'assistant']);

  await page.click('#chat-clear');
  assert.equal(await page.locator('.chat-bubble').count(), 0);
  assert.ok(await page.locator('#chat-empty').count());
});

test('voice input: mic button fills the text field on both tabs that take text', async () => {
  await go('ai-draft');
  await page.fill('#draft-notes', 'Polite.');
  await page.click('[data-mic]');
  await page.waitForFunction(() => document.querySelector('#draft-notes').value.includes('spoken words'));
  assert.equal(await page.inputValue('#draft-notes'), 'Polite. spoken words');

  await go('ai-ask');
  await page.click('[data-mic]');
  await page.waitForFunction(() => document.querySelector('#ask-input').value === 'spoken words');
});

test('voice input: no mic button where speech recognition is unsupported', async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; });
  const p = await ctx.newPage();
  await p.goto(`${base}/#/ai-ask`);
  await p.waitForSelector('#ask-input');
  assert.equal(await p.locator('[data-mic]').count(), 0);
  await ctx.close();
});

test('when the model is down: banner on every tab and clear errors', async () => {
  down = true;
  try {
    for (const key of ['ai-summary', 'ai-draft', 'ai-ask']) {
      await go(key);
      await page.waitForSelector('#ai-offline');
      assert.match(await page.textContent('#ai-offline'), /ollama serve/);
    }
    await page.fill('#ask-input', 'anything');
    await page.click('#ask-go');
    await page.waitForSelector('.chat-bubble.error');
    assert.match(await page.textContent('.chat-bubble.error'), /Cannot reach the AI model/);
    assert.equal(await page.locator('#ask-go').isEnabled(), true);

    await go('ai-draft');
    await page.fill('#draft-notes', 'x');
    await page.click('#ai-go');
    await page.waitForSelector('#ai-error');
    assert.match(await page.textContent('#ai-error'), /Cannot reach the AI model/);
  } finally { down = false; }
});

test('AI tabs work on a phone-sized screen without sideways scrolling', async () => {
  await page.setViewportSize({ width: 375, height: 700 });
  for (const key of ['ai-summary', 'ai-draft', 'ai-ask']) {
    await go(key);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, key);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
});
