const path = require('node:path');
const express = require('express');
const { crudRouter } = require('./crud');
const entities = require('./entities');
const { createAi } = require('./ai');
const { aiRouter } = require('./aiRoutes');

// Builds the Express app around a database handle (tests pass an in-memory one).
// `ai` is the language-model client; tests pass a fake one.
function createApp(db, { ai = createAi() } = {}) {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

  // Describes every entity so the UI can build its tables and forms generically.
  app.get('/api/schema', (req, res) => {
    res.json(entities.map((e) => ({ key: e.key, table: e.table, label: e.label, fields: e.fields })));
  });

  for (const spec of entities) app.use(`/api/${spec.key}`, crudRouter(db, spec));

  app.use('/api/ai', aiRouter(db, ai));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use('/vendor/bootstrap', express.static(path.join(__dirname, '..', 'node_modules', 'bootstrap', 'dist')));
  app.use('/vendor/bootstrap-icons', express.static(path.join(__dirname, '..', 'node_modules', 'bootstrap-icons', 'font')));

  // Malformed JSON and anything unexpected.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });
  return app;
}

module.exports = { createApp };
