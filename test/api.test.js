const test = require('node:test');
const assert = require('node:assert/strict');
const { makeApi, seedBasics } = require('./helpers');

test('health and schema endpoints', async () => {
  const { api } = makeApi();
  assert.equal((await api.get('/api/health')).body.status, 'ok');
  const schema = (await api.get('/api/schema')).body;
  assert.deepEqual(schema.map((e) => e.key), ['hotel-branches', 'customers', 'employees', 'stays', 'reviews']);
});

test('unknown API route returns 404 JSON; bad JSON returns 400', async () => {
  const { api } = makeApi();
  assert.equal((await api.get('/api/nope')).status, 404);
  const bad = await api.post('/api/customers').set('Content-Type', 'application/json').send('{oops');
  assert.equal(bad.status, 400);
});

test('hotel branch: full CRUD, only name is needed', async () => {
  const { api } = makeApi();
  const missing = await api.post('/api/hotel-branches').send({ city: 'Rome' });
  assert.equal(missing.status, 422);
  assert.equal(missing.body.errors.name, 'Name is required');

  const created = await api.post('/api/hotel-branches').send({ name: 'Grand' });
  assert.equal(created.status, 201);
  assert.equal(created.body.address, null);
  const id = created.body.id;

  const updated = await api.put(`/api/hotel-branches/${id}`).send({ name: 'Grand 2', city: 'Rome' });
  assert.equal(updated.body.name, 'Grand 2');
  assert.equal((await api.get(`/api/hotel-branches/${id}`)).body.city, 'Rome');
  assert.equal((await api.get('/api/hotel-branches')).body.length, 1);

  assert.equal((await api.delete(`/api/hotel-branches/${id}`)).status, 204);
  assert.equal((await api.get(`/api/hotel-branches/${id}`)).status, 404);
  assert.equal((await api.delete(`/api/hotel-branches/${id}`)).status, 404);
  assert.equal((await api.put(`/api/hotel-branches/${id}`).send({ name: 'x' })).status, 404);
});

test('customer: needs name and passport id; passport id is unique', async () => {
  const { api } = makeApi();
  const r = await api.post('/api/customers').send({});
  assert.deepEqual(Object.keys(r.body.errors).sort(), ['name', 'passport_id']);

  const a = await api.post('/api/customers').send({ name: 'Ann', passport_id: 'X1' });
  assert.equal(a.status, 201);
  const dup = await api.post('/api/customers').send({ name: 'Other', passport_id: 'X1' });
  assert.equal(dup.status, 422);
  assert.match(dup.body.errors.passport_id, /already in use/);

  // Updating a customer without changing the passport id is fine.
  assert.equal((await api.put(`/api/customers/${a.body.id}`).send({ name: 'Ann B', passport_id: 'X1' })).status, 200);
  // But taking another customer's passport id is not.
  const b = await api.post('/api/customers').send({ name: 'Bo', passport_id: 'X2' });
  assert.equal((await api.put(`/api/customers/${b.body.id}`).send({ name: 'Bo', passport_id: 'X1' })).status, 422);
});

test('employee: needs a name and an existing hotel branch', async () => {
  const { api } = makeApi();
  const r = await api.post('/api/employees').send({ name: 'Bob' });
  assert.equal(r.body.errors.hotel_branch_id, 'Hotel branch is required');
  const ghost = await api.post('/api/employees').send({ name: 'Bob', hotel_branch_id: 99 });
  assert.equal(ghost.body.errors.hotel_branch_id, 'Hotel branch does not exist');

  const { branch, employee } = await seedBasics(api);
  assert.equal(employee.hotel_branch_name, 'Grand');
  assert.equal(employee.hotel_branch_id, branch.id);
});

test('stay: needs customer, branch and dates; end must not precede start', async () => {
  const { api } = makeApi();
  const { branch, customer } = await seedBasics(api);
  const empty = await api.post('/api/stays').send({});
  assert.deepEqual(Object.keys(empty.body.errors).sort(), ['customer_id', 'end_date', 'hotel_branch_id', 'start_date']);

  const backwards = await api.post('/api/stays').send({
    customer_id: customer.id, hotel_branch_id: branch.id, start_date: '2026-03-10', end_date: '2026-03-01',
  });
  assert.equal(backwards.status, 422);
  assert.match(backwards.body.errors.end_date, /on or after/);

  const sameDay = await api.post('/api/stays').send({
    customer_id: customer.id, hotel_branch_id: branch.id, start_date: '2026-03-10', end_date: '2026-03-10',
  });
  assert.equal(sameDay.status, 201);
});

test('review: needs customer, stay, branch, employee and a 1-5 rating; comment is optional', async () => {
  const { api } = makeApi();
  const { branch, customer, employee, stay } = await seedBasics(api);
  const empty = await api.post('/api/reviews').send({});
  assert.deepEqual(Object.keys(empty.body.errors).sort(), ['customer_id', 'employee_id', 'hotel_branch_id', 'rating', 'stay_id']);

  const base = { customer_id: customer.id, stay_id: stay.id, hotel_branch_id: branch.id, employee_id: employee.id };
  assert.equal((await api.post('/api/reviews').send({ ...base, rating: 0 })).status, 422);
  assert.equal((await api.post('/api/reviews').send({ ...base, rating: 6 })).status, 422);

  const ok = await api.post('/api/reviews').send({ ...base, rating: 5 });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.comment, null);
  const withText = await api.put(`/api/reviews/${ok.body.id}`).send({ ...base, rating: 4, comment: 'Polite guest' });
  assert.equal(withText.body.comment, 'Polite guest');
  assert.equal(withText.body.employee_name, 'Bob');
});

test('review: stay must match customer and branch; employee must work at the branch', async () => {
  const { api } = makeApi();
  const { branch, customer, employee, stay } = await seedBasics(api);
  const other = (await api.post('/api/customers').send({ name: 'Zed', passport_id: 'P2' })).body;
  const branch2 = (await api.post('/api/hotel-branches').send({ name: 'Plaza' })).body;
  const emp2 = (await api.post('/api/employees').send({ name: 'Eve', hotel_branch_id: branch2.id })).body;
  const base = { customer_id: customer.id, stay_id: stay.id, hotel_branch_id: branch.id, employee_id: employee.id, rating: 3 };

  const wrongCustomer = await api.post('/api/reviews').send({ ...base, customer_id: other.id });
  assert.match(wrongCustomer.body.errors.stay_id, /different customer/);
  const wrongBranch = await api.post('/api/reviews').send({ ...base, hotel_branch_id: branch2.id });
  assert.match(wrongBranch.body.errors.hotel_branch_id, /different hotel branch/);
  const wrongEmployee = await api.post('/api/reviews').send({ ...base, employee_id: emp2.id });
  assert.match(wrongEmployee.body.errors.employee_id, /different hotel branch/);
});

test('deleting a record that others depend on is blocked with a clear message', async () => {
  const { api } = makeApi();
  const { branch, customer, employee, stay } = await seedBasics(api);
  await api.post('/api/reviews').send({
    customer_id: customer.id, stay_id: stay.id, hotel_branch_id: branch.id, employee_id: employee.id, rating: 5,
  });
  for (const [path, id] of [
    ['customers', customer.id], ['employees', employee.id], ['stays', stay.id], ['hotel-branches', branch.id],
  ]) {
    const r = await api.delete(`/api/${path}/${id}`);
    assert.equal(r.status, 409, path);
    assert.match(r.body.error, /Cannot delete/);
  }
  assert.match((await api.delete(`/api/customers/${customer.id}`)).body.error, /2 (stay|review)s?|1 stay/);
});

test('deleting works once dependents are gone (bottom-up)', async () => {
  const { api } = makeApi();
  const { branch, customer, employee, stay } = await seedBasics(api);
  const review = (await api.post('/api/reviews').send({
    customer_id: customer.id, stay_id: stay.id, hotel_branch_id: branch.id, employee_id: employee.id, rating: 5,
  })).body;
  for (const [path, id] of [
    ['reviews', review.id], ['stays', stay.id], ['employees', employee.id], ['customers', customer.id], ['hotel-branches', branch.id],
  ]) {
    assert.equal((await api.delete(`/api/${path}/${id}`)).status, 204, path);
  }
});

test('employee with reviews cannot move branches; stay with reviews cannot change customer/branch', async () => {
  const { api } = makeApi();
  const { branch, customer, employee, stay } = await seedBasics(api);
  await api.post('/api/reviews').send({
    customer_id: customer.id, stay_id: stay.id, hotel_branch_id: branch.id, employee_id: employee.id, rating: 5,
  });
  const branch2 = (await api.post('/api/hotel-branches').send({ name: 'Plaza' })).body;
  const other = (await api.post('/api/customers').send({ name: 'Zed', passport_id: 'P2' })).body;

  const moveEmp = await api.put(`/api/employees/${employee.id}`).send({ name: 'Bob', hotel_branch_id: branch2.id });
  assert.equal(moveEmp.status, 422);
  const moveStayBranch = await api.put(`/api/stays/${stay.id}`).send({
    customer_id: customer.id, hotel_branch_id: branch2.id, start_date: '2026-01-01', end_date: '2026-01-05',
  });
  assert.match(moveStayBranch.body.errors.hotel_branch_id, /has reviews/);
  const moveStayCust = await api.put(`/api/stays/${stay.id}`).send({
    customer_id: other.id, hotel_branch_id: branch.id, start_date: '2026-01-01', end_date: '2026-01-05',
  });
  assert.match(moveStayCust.body.errors.customer_id, /has reviews/);
  // Changing only the dates is still allowed.
  const dates = await api.put(`/api/stays/${stay.id}`).send({
    customer_id: customer.id, hotel_branch_id: branch.id, start_date: '2026-01-02', end_date: '2026-01-06',
  });
  assert.equal(dates.status, 200);
});
