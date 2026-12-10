module.exports = {
  key: 'hotel-branches',
  table: 'hotel_branch',
  label: 'Hotel branch',
  fields: [
    { name: 'name', label: 'Name', type: 'string', required: true, max: 120 },
    { name: 'address', label: 'Address', type: 'string', max: 200 },
    { name: 'city', label: 'City', type: 'string', max: 80 },
  ],
  selectSql: `SELECT t.*, t.name || COALESCE(' – ' || t.city, '') AS label FROM hotel_branch t`,
  guards: [
    { table: 'employee', column: 'hotel_branch_id', noun: 'employee' },
    { table: 'stay', column: 'hotel_branch_id', noun: 'stay' },
    { table: 'review', column: 'hotel_branch_id', noun: 'review' },
  ],
};
