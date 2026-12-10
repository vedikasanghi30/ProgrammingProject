// Browser end-to-end tests (Playwright + Chromium) against a real running server.
// Run with: npm run test:e2e
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { openDb } = require('../../server/db');
const { createApp } = require('../../server/app');

let server, browser, page, base;

test.before(async () => {
  server = await new Promise((resolve) => {
    const s = createApp(openDb(':memory:')).listen(0, () => resolve(s));
  });
  base = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();
  page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => { throw e; });
});

test.after(async () => {
  await browser.close();
  await new Promise((r) => server.close(r));
});

const go = async (key) => { await page.goto(`${base}/#/${key}`); await page.waitForSelector('#add'); };
const toastText = async () => (await page.locator('.toast.show .toast-body').last().textContent()).trim();
const rowCount = () => page.locator('#entity-table tbody tr').count();
const openForm = async (sel) => { await page.click(sel); await page.waitForSelector('#entity-form'); };
const save = async () => { await page.click('#save'); };
const afterSave = async () => { await page.waitForSelector('.modal', { state: 'detached' }); };

test('dashboard loads with empty states', async () => {
  await page.goto(base);
  await page.waitForSelector('#avg-rating');
  assert.equal((await page.textContent('#avg-rating')).trim(), '–');
  assert.match(await page.textContent('body'), /No reviews yet/);
});

test('hotel branch: needs name (validation), then add', async () => {
  await go('hotel-branches');
  assert.match(await page.textContent('.empty-state'), /No hotel branches yet/);
  await openForm('#add');
  await page.fill('#f-city', 'Paris');
  await save();
  await page.waitForSelector('#err-name:visible');
  assert.equal((await page.textContent('#err-name')).trim(), 'Name is required');
  assert.ok(await page.locator('#f-name.is-invalid').count());
  await page.fill('#f-name', 'Grand Plaza');
  await save();
  await afterSave();
  assert.equal(await toastText(), 'Hotel branch added');
  assert.equal(await rowCount(), 1);
  // second branch for cross-branch tests later
  await openForm('#add');
  await page.fill('#f-name', 'Seaside Inn');
  await save(); await afterSave();
  assert.equal(await rowCount(), 2);
});

test('customer: needs name and passport id; duplicate passport rejected', async () => {
  await go('customers');
  await openForm('#add'); await save();
  await page.waitForSelector('#err-passport_id:visible');
  assert.equal((await page.textContent('#err-passport_id')).trim(), 'Passport ID is required');
  await page.fill('#f-name', 'Ann Lee'); await page.fill('#f-passport_id', 'P100');
  await save(); await afterSave();
  await openForm('#add');
  await page.fill('#f-name', 'Someone Else'); await page.fill('#f-passport_id', 'P100');
  await save();
  await page.waitForSelector('#err-passport_id:visible');
  assert.match(await page.textContent('#err-passport_id'), /already in use/);
  await page.fill('#f-passport_id', 'P200');
  await save(); await afterSave();
  assert.equal(await rowCount(), 2);
});

test('employee: picks a hotel branch from a dropdown', async () => {
  await go('employees');
  await openForm('#add');
  await page.fill('#f-name', 'Bob Hart');
  await save();
  await page.waitForSelector('#err-hotel_branch_id:visible');
  await page.selectOption('#f-hotel_branch_id', { label: 'Grand Plaza – Paris' });
  await save(); await afterSave();
  assert.match(await page.textContent('#entity-table tbody'), /Bob Hart.*Grand Plaza/);
});

test('stay: dates validated (end before start rejected)', async () => {
  await go('stays');
  await openForm('#add');
  await page.selectOption('#f-customer_id', { label: 'Ann Lee (P100)' });
  await page.selectOption('#f-hotel_branch_id', { label: 'Grand Plaza – Paris' });
  await page.fill('#f-start_date', '2026-05-10');
  await page.fill('#f-end_date', '2026-05-01');
  await save();
  await page.waitForSelector('#err-end_date:visible');
  assert.match(await page.textContent('#err-end_date'), /on or after/);
  await page.fill('#f-end_date', '2026-05-14');
  await save(); await afterSave();
  assert.equal(await rowCount(), 1);
});

test('review: dependent dropdowns, star rating, optional comment', async () => {
  await go('reviews');
  await openForm('#add');
  // Nothing chosen yet: stay and employee are gated behind customer / branch.
  assert.match(await page.locator('#f-stay_id option').first().textContent(), /Select a customer first/);
  await page.click('.star-input button[data-value="4"]');
  await page.selectOption('#f-customer_id', { label: 'Ann Lee (P100)' });
  assert.equal(await page.locator('#f-stay_id option').count(), 2); // placeholder + her one stay
  await page.selectOption('#f-stay_id', { index: 1 });
  // Picking the stay fills in the branch, which unlocks that branch's employees.
  assert.equal(await page.locator('#f-hotel_branch_id option:checked').textContent(), 'Grand Plaza – Paris');
  assert.equal(await page.locator('#f-employee_id option').count(), 2);
  await page.selectOption('#f-employee_id', { label: 'Bob Hart' });
  await save(); await afterSave();
  assert.equal(await toastText(), 'Review added');
  assert.equal(await page.locator('#entity-table tbody .bi-star-fill:not(.off)').count(), 4);

  // Edit: bump to 5 stars and add the optional comment.
  await openForm('tr[data-id] [data-action="edit"]');
  assert.equal(await page.locator('.star-input button.on').count(), 4);
  await page.click('.star-input button[data-value="5"]');
  await page.fill('#f-comment', 'Polite and tidy');
  await save(); await afterSave();
  assert.match(await page.textContent('#entity-table tbody'), /Polite and tidy/);
});

test('review: employee from another branch is not offered', async () => {
  await go('employees');
  await openForm('#add');
  await page.fill('#f-name', 'Eve Cole');
  await page.selectOption('#f-hotel_branch_id', { label: 'Seaside Inn' });
  await save(); await afterSave();
  await go('reviews');
  await openForm('tr[data-id] [data-action="edit"]');
  const options = await page.locator('#f-employee_id option').allTextContents();
  assert.ok(options.includes('Bob Hart'));
  assert.ok(!options.includes('Eve Cole'));
  await page.click('.modal [data-bs-dismiss="modal"] >> text=Cancel');
  await page.waitForSelector('.modal', { state: 'detached' });
});

test('dashboard reflects the data', async () => {
  await page.goto(base);
  await page.waitForSelector('#avg-rating');
  assert.equal((await page.textContent('#avg-rating')).trim(), '5.0');
  assert.match(await page.textContent('[data-stat="customers"]'), /2/);
  assert.match(await page.textContent('body'), /Polite and tidy/);
});

test('edit a customer, search and sort the list', async () => {
  await go('customers');
  await openForm('tr:has-text("Someone Else") [data-action="edit"]');
  await page.fill('#f-name', 'Zed Zane');
  await save(); await afterSave();
  assert.equal(await toastText(), 'Customer updated');
  await page.fill('#search', 'zed');
  assert.equal(await rowCount(), 1);
  await page.fill('#search', '');
  await page.click('th[data-col="name"]');
  assert.match(await page.locator('#entity-table tbody tr').first().textContent(), /Ann Lee/);
  await page.click('th[data-col="name"]');
  assert.match(await page.locator('#entity-table tbody tr').first().textContent(), /Zed Zane/);
});

test('delete: cancel keeps the row, blocked delete explains why, bottom-up delete works', async () => {
  await go('customers');
  await page.click('tr:has-text("Zed Zane") [data-action="delete"]');
  await page.click('.modal .btn-light');
  await page.waitForSelector('.modal', { state: 'detached' });
  assert.equal(await rowCount(), 2);

  // Ann has a stay and a review, so deleting her is refused.
  await page.click('tr:has-text("Ann Lee") [data-action="delete"]');
  await page.click('#confirm-yes');
  await page.waitForSelector('.toast.show .toast-body:has-text("Cannot delete")');
  assert.match(await toastText(), /Cannot delete this customer/);
  assert.equal(await rowCount(), 2);

  // Remove dependents first, then she can go.
  for (const key of ['reviews', 'stays']) {
    await go(key);
    await page.click('tr[data-id] [data-action="delete"]');
    await page.click('#confirm-yes');
    await page.waitForSelector('.empty-state');
  }
  await go('customers');
  await page.click('tr:has-text("Ann Lee") [data-action="delete"]');
  await page.click('#confirm-yes');
  await page.waitForFunction(() => document.querySelectorAll('#entity-table tbody tr').length === 1);
  assert.equal(await rowCount(), 1);
});

test('layout works on a phone-sized screen', async () => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto(base);
  await page.waitForSelector('#avg-rating');
  assert.ok(await page.locator('.navbar-toggler').isVisible());
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false);
});
