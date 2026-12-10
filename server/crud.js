const express = require('express');
const { validate } = require('./validate');

// Builds a CRUD router for one entity spec.
// spec: { table, label, fields, selectSql, uniqueFields, guards, crossCheck }
//  - selectSql: SELECT ... FROM <table> t ... (must expose t.* and a `label` column)
//  - guards: [{ table, column, noun }] records that block deletion
//  - crossCheck(db, values, existing): returns { field: message } for rules that span entities
function crudRouter(db, spec) {
  const router = express.Router();
  const getOne = (id) => db.prepare(`${spec.selectSql} WHERE t.id = ?`).get(id);

  function check(body, existing) {
    const { errors, values } = validate(spec.fields, body);

    for (const f of spec.fields) {
      if (f.ref && values[f.name] != null && !errors[f.name]) {
        const found = db.prepare(`SELECT 1 FROM ${f.ref} WHERE id = ?`).get(values[f.name]);
        if (!found) errors[f.name] = `${f.label} does not exist`;
      }
    }
    for (const name of spec.uniqueFields || []) {
      if (values[name] == null || errors[name]) continue;
      const dup = db.prepare(`SELECT id FROM ${spec.table} WHERE ${name} = ?`).get(values[name]);
      if (dup && (!existing || dup.id !== existing.id)) {
        const f = spec.fields.find((x) => x.name === name);
        errors[name] = `${f.label} is already in use`;
      }
    }
    if (spec.crossCheck && Object.keys(errors).length === 0) {
      Object.assign(errors, spec.crossCheck(db, values, existing) || {});
    }
    return { errors, values };
  }

  router.get('/', (req, res) => {
    res.json(db.prepare(`${spec.selectSql} ORDER BY t.id`).all());
  });

  router.get('/:id', (req, res) => {
    const row = getOne(req.params.id);
    if (!row) return res.status(404).json({ error: `${spec.label} not found` });
    res.json(row);
  });

  router.post('/', (req, res) => {
    const { errors, values } = check(req.body, null);
    if (Object.keys(errors).length) return res.status(422).json({ errors });
    const names = spec.fields.map((f) => f.name);
    const info = db
      .prepare(`INSERT INTO ${spec.table} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`)
      .run(...names.map((n) => values[n]));
    res.status(201).json(getOne(info.lastInsertRowid));
  });

  router.put('/:id', (req, res) => {
    const existing = db.prepare(`SELECT * FROM ${spec.table} WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: `${spec.label} not found` });
    const { errors, values } = check(req.body, existing);
    if (Object.keys(errors).length) return res.status(422).json({ errors });
    const names = spec.fields.map((f) => f.name);
    db.prepare(`UPDATE ${spec.table} SET ${names.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`).run(
      ...names.map((n) => values[n]),
      existing.id
    );
    res.json(getOne(existing.id));
  });

  router.delete('/:id', (req, res) => {
    const existing = db.prepare(`SELECT id FROM ${spec.table} WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: `${spec.label} not found` });
    for (const g of spec.guards || []) {
      const { n } = db.prepare(`SELECT COUNT(*) AS n FROM ${g.table} WHERE ${g.column} = ?`).get(existing.id);
      if (n > 0) {
        return res.status(409).json({
          error: `Cannot delete this ${spec.label.toLowerCase()}: it still has ${n} ${g.noun}${n === 1 ? '' : 's'}. Delete those first.`,
        });
      }
    }
    db.prepare(`DELETE FROM ${spec.table} WHERE id = ?`).run(existing.id);
    res.status(204).end();
  });

  return router;
}

module.exports = { crudRouter };
