const test = require('node:test');
const assert = require('node:assert/strict');
const { validate, isRealDate } = require('../server/validate');

const fields = [
  { name: 'name', label: 'Name', type: 'string', required: true, max: 5 },
  { name: 'note', label: 'Note', type: 'string' },
  { name: 'stars', label: 'Stars', type: 'integer', required: true, min: 1, max: 5 },
  { name: 'day', label: 'Day', type: 'date' },
];

test('"needs" fields are required, "can" fields may be omitted', () => {
  const { errors, values } = validate(fields, {});
  assert.deepEqual(Object.keys(errors).sort(), ['name', 'stars']);
  assert.equal(values.note, null);
  assert.equal(values.day, null);
});

test('blank and whitespace-only strings count as missing', () => {
  const { errors } = validate(fields, { name: '   ', stars: 3 });
  assert.equal(errors.name, 'Name is required');
});

test('strings are trimmed and length-limited', () => {
  assert.equal(validate(fields, { name: ' abc ', stars: 3 }).values.name, 'abc');
  assert.match(validate(fields, { name: 'abcdef', stars: 3 }).errors.name, /at most 5/);
});

test('rejects non-string text', () => {
  assert.match(validate(fields, { name: 42, stars: 3 }).errors.name, /must be text/);
});

test('integers: accepts numeric strings, rejects decimals, text and out-of-range', () => {
  assert.equal(validate(fields, { name: 'a', stars: '4' }).values.stars, 4);
  assert.match(validate(fields, { name: 'a', stars: 2.5 }).errors.stars, /whole number/);
  assert.match(validate(fields, { name: 'a', stars: 'abc' }).errors.stars, /whole number/);
  assert.match(validate(fields, { name: 'a', stars: 0 }).errors.stars, /at least 1/);
  assert.match(validate(fields, { name: 'a', stars: 6 }).errors.stars, /at most 5/);
});

test('dates must be real YYYY-MM-DD dates', () => {
  assert.equal(validate(fields, { name: 'a', stars: 1, day: '2026-02-28' }).errors.day, undefined);
  assert.match(validate(fields, { name: 'a', stars: 1, day: '2026-02-30' }).errors.day, /valid date/);
  assert.match(validate(fields, { name: 'a', stars: 1, day: '28/02/2026' }).errors.day, /valid date/);
  assert.equal(isRealDate('2024-02-29'), true);
  assert.equal(isRealDate('2025-02-29'), false);
});

test('handles a missing or non-object body', () => {
  assert.equal(Object.keys(validate(fields, undefined).errors).length, 2);
  assert.equal(Object.keys(validate(fields, 'x').errors).length, 2);
});

test('unknown field types are a programming error', () => {
  assert.throws(() => validate([{ name: 'x', label: 'X', type: 'blob', required: true }], { x: 1 }), /Unknown field type/);
});
