module.exports = {
  key: 'customers',
  table: 'customer',
  label: 'Customer',
  fields: [
    { name: 'name', label: 'Name', type: 'string', required: true, max: 120 },
    { name: 'passport_id', label: 'Passport ID', type: 'string', required: true, max: 40 },
  ],
  uniqueFields: ['passport_id'],
  selectSql: `SELECT t.*, t.name || ' (' || t.passport_id || ')' AS label FROM customer t`,
  guards: [
    { table: 'stay', column: 'customer_id', noun: 'stay' },
    { table: 'review', column: 'customer_id', noun: 'review' },
  ],
};
