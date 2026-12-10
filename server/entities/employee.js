module.exports = {
  key: 'employees',
  table: 'employee',
  label: 'Employee',
  fields: [
    { name: 'name', label: 'Name', type: 'string', required: true, max: 120 },
    { name: 'hotel_branch_id', label: 'Hotel branch', type: 'integer', required: true, ref: 'hotel_branch' },
  ],
  selectSql: `SELECT t.*, t.name AS label, b.name AS hotel_branch_name
              FROM employee t JOIN hotel_branch b ON b.id = t.hotel_branch_id`,
  guards: [{ table: 'review', column: 'employee_id', noun: 'review' }],
  // An employee who wrote reviews can't be moved to another branch.
  crossCheck(db, v, existing) {
    if (existing && existing.hotel_branch_id !== v.hotel_branch_id) {
      const { n } = db.prepare('SELECT COUNT(*) AS n FROM review WHERE employee_id = ?').get(existing.id);
      if (n > 0) return { hotel_branch_id: 'Hotel branch cannot change: this employee has written reviews' };
    }
  },
};
