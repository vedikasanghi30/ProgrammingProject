const path = require('node:path');
const { openDb } = require('./db');

const BRANCHES = [
  ['Grand Plaza', '12 Rue de Rivoli', 'Paris'],
  ['Seaside Inn', '5 Marine Drive', 'Lisbon'],
  ['Alpine Lodge', '88 Bergstrasse', 'Zurich'],
];
const EMPLOYEES = [
  ['Marie Dubois', 0], ['Luc Bernard', 0], ['Inês Costa', 1], ['Tiago Ramos', 1], ['Anna Keller', 2], ['Jonas Meier', 2],
];
const CUSTOMERS = [
  ['Ann Lee', 'P1001'], ['Carlos Ortega', 'P1002'], ['Priya Nair', 'P1003'], ['Tom Becker', 'P1004'],
  ['Yuki Tanaka', 'P1005'], ['Sara Haddad', 'P1006'], ['Liam O’Connor', 'P1007'], ['Mia Rossi', 'P1008'],
];
// [customer, branch, start, end]
const STAYS = [
  [0, 0, '2026-01-04', '2026-01-09'], [1, 0, '2026-02-10', '2026-02-12'], [2, 1, '2026-03-01', '2026-03-08'],
  [3, 1, '2026-03-15', '2026-03-18'], [4, 2, '2026-04-02', '2026-04-06'], [5, 2, '2026-04-20', '2026-04-23'],
  [6, 0, '2026-05-05', '2026-05-07'], [7, 1, '2026-05-12', '2026-05-19'], [0, 2, '2026-06-01', '2026-06-04'],
];
// [stay index, employee index, rating, comment]
const REVIEWS = [
  [0, 0, 5, 'Courteous, tidy room, left on time.'], [1, 1, 4, null], [2, 2, 5, 'A pleasure to host.'],
  [3, 3, 2, 'Noise complaints from neighbouring rooms.'], [4, 4, 4, null], [5, 5, 1, 'Damaged furniture and a late checkout.'],
  [6, 0, 3, 'Fine overall, slightly demanding.'], [7, 2, 5, null],
];

// Fills an empty database with sample data. Does nothing if data already exists.
function seed(db) {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM hotel_branch').get();
  if (n > 0) return false;
  const add = (sql, ...args) => Number(db.prepare(sql).run(...args).lastInsertRowid);
  const branch = BRANCHES.map((b) => add('INSERT INTO hotel_branch (name, address, city) VALUES (?,?,?)', ...b));
  const emp = EMPLOYEES.map(([name, b]) => add('INSERT INTO employee (name, hotel_branch_id) VALUES (?,?)', name, branch[b]));
  const cust = CUSTOMERS.map((c) => add('INSERT INTO customer (name, passport_id) VALUES (?,?)', ...c));
  const stay = STAYS.map(([c, b, s, e]) =>
    add('INSERT INTO stay (customer_id, hotel_branch_id, start_date, end_date) VALUES (?,?,?,?)', cust[c], branch[b], s, e));
  for (const [s, e, rating, comment] of REVIEWS) {
    const [c, b] = STAYS[s];
    add('INSERT INTO review (customer_id, stay_id, hotel_branch_id, employee_id, rating, comment) VALUES (?,?,?,?,?,?)',
      cust[c], stay[s], branch[b], emp[e], rating, comment);
  }
  return true;
}

module.exports = { seed };

if (require.main === module) {
  const db = openDb(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'app.db'));
  console.log(seed(db) ? 'Sample data added.' : 'Database already has data; nothing changed.');
}
