const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { openDb } = require('../server/db');
const { createApp } = require('../server/app');
const { seed } = require('../server/seed');

test('seed fills an empty database with consistent data', async () => {
  const db = openDb(':memory:');
  assert.equal(seed(db), true);
  const count = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
  assert.deepEqual(['hotel_branch', 'employee', 'customer', 'stay', 'review'].map(count), [3, 6, 8, 9, 8]);

  // Every review's stay matches its customer and branch, and its employee works at that branch.
  const bad = db.prepare(`
    SELECT COUNT(*) AS n FROM review r
    JOIN stay s ON s.id = r.stay_id JOIN employee e ON e.id = r.employee_id
    WHERE s.customer_id != r.customer_id OR s.hotel_branch_id != r.hotel_branch_id OR e.hotel_branch_id != r.hotel_branch_id`).get();
  assert.equal(bad.n, 0);

  // Seeded rows are served by the API and can be re-saved through its validation.
  const api = request(createApp(db));
  const reviews = (await api.get('/api/reviews')).body;
  const r = reviews[0];
  const resave = await api.put(`/api/reviews/${r.id}`).send(r);
  assert.equal(resave.status, 200);
});

test('seed never overwrites existing data', () => {
  const db = openDb(':memory:');
  db.prepare("INSERT INTO hotel_branch (name) VALUES ('Mine')").run();
  assert.equal(seed(db), false);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hotel_branch').get().n, 1);
});
