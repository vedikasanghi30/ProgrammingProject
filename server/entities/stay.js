module.exports = {
  key: 'stays',
  table: 'stay',
  label: 'Stay',
  fields: [
    { name: 'customer_id', label: 'Customer', type: 'integer', required: true, ref: 'customer' },
    { name: 'hotel_branch_id', label: 'Hotel branch', type: 'integer', required: true, ref: 'hotel_branch' },
    { name: 'start_date', label: 'Start date', type: 'date', required: true },
    { name: 'end_date', label: 'End date', type: 'date', required: true },
  ],
  selectSql: `SELECT t.*, c.name AS customer_name, b.name AS hotel_branch_name,
                     c.name || ' @ ' || b.name || ' (' || t.start_date || ' → ' || t.end_date || ')' AS label
              FROM stay t JOIN customer c ON c.id = t.customer_id JOIN hotel_branch b ON b.id = t.hotel_branch_id`,
  guards: [{ table: 'review', column: 'stay_id', noun: 'review' }],
  crossCheck(db, v, existing) {
    const errors = {};
    if (v.end_date < v.start_date) errors.end_date = 'End date must be on or after the start date';
    // A stay with reviews can't be moved to another customer or branch.
    if (existing) {
      const { n } = db.prepare('SELECT COUNT(*) AS n FROM review WHERE stay_id = ?').get(existing.id);
      if (n > 0 && existing.customer_id !== v.customer_id) errors.customer_id = 'Customer cannot change: this stay has reviews';
      if (n > 0 && existing.hotel_branch_id !== v.hotel_branch_id) errors.hotel_branch_id = 'Hotel branch cannot change: this stay has reviews';
    }
    return errors;
  },
};
