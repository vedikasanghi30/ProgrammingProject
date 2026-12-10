const path = require('node:path');
const { openDb } = require('./db');
const { createApp } = require('./app');

const db = openDb(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'app.db'));
const port = process.env.PORT || 3000;
createApp(db).listen(port, () => console.log(`Server running at http://localhost:${port}`));
