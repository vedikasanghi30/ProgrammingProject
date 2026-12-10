const request = require('supertest');
const { openDb } = require('../server/db');
const { createApp } = require('../server/app');

// Fresh in-memory app per test file/test.
function makeApi() {
  const db = openDb(':memory:');
  return { db, api: request(createApp(db)) };
}

// Creates a branch, customer, employee, stay and returns their ids.
async function seedBasics(api) {
  const branch = (await api.post('/api/hotel-branches').send({ name: 'Grand', city: 'Paris' })).body;
  const customer = (await api.post('/api/customers').send({ name: 'Ann', passport_id: 'P1' })).body;
  const employee = (await api.post('/api/employees').send({ name: 'Bob', hotel_branch_id: branch.id })).body;
  const stay = (
    await api.post('/api/stays').send({
      customer_id: customer.id, hotel_branch_id: branch.id, start_date: '2026-01-01', end_date: '2026-01-05',
    })
  ).body;
  return { branch, customer, employee, stay };
}

module.exports = { makeApi, seedBasics };
