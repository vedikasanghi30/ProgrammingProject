module.exports = {
  key: 'reviews',
  table: 'review',
  label: 'Review',
  fields: [
    { name: 'customer_id', label: 'Customer', type: 'integer', required: true, ref: 'customer' },
    { name: 'stay_id', label: 'Stay', type: 'integer', required: true, ref: 'stay' },
    { name: 'hotel_branch_id', label: 'Hotel branch', type: 'integer', required: true, ref: 'hotel_branch' },
    { name: 'employee_id', label: 'Employee', type: 'integer', required: true, ref: 'employee' },
    { name: 'rating', label: 'Rating', type: 'integer', required: true, min: 1, max: 5 },
    { name: 'comment', label: 'Comment', type: 'string', max: 2000 },
  ],
  selectSql: `SELECT t.*, c.name AS customer_name, b.name AS hotel_branch_name, e.name AS employee_name,
                     c.name || ' – ' || t.rating || '★' AS label
              FROM review t JOIN customer c ON c.id = t.customer_id JOIN hotel_branch b ON b.id = t.hotel_branch_id
              JOIN employee e ON e.id = t.employee_id`,
  guards: [],
  crossCheck(db, v) {
    const errors = {};
    const stay = db.prepare('SELECT customer_id, hotel_branch_id FROM stay WHERE id = ?').get(v.stay_id);
    if (stay.customer_id !== v.customer_id) errors.stay_id = 'This stay belongs to a different customer';
    else if (stay.hotel_branch_id !== v.hotel_branch_id) errors.hotel_branch_id = 'This stay took place at a different hotel branch';
    const emp = db.prepare('SELECT hotel_branch_id FROM employee WHERE id = ?').get(v.employee_id);
    if (emp.hotel_branch_id !== v.hotel_branch_id) errors.employee_id = 'This employee works at a different hotel branch';
    return errors;
  },
};
