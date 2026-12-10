const express = require('express');
const { validate } = require('./validate');
const { AiError } = require('./ai');
const data = require('./aiData');

// Routes for the three AI tabs. `ai` is injected so tests can use a fake model.
function aiRouter(db, ai) {
  const router = express.Router();
  const fail = (res, errors) => res.status(422).json({ errors });

  // Turns model failures into clean JSON errors instead of a 500.
  const handler = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      if (e instanceof AiError) return res.status(e.status).json({ error: e.message });
      throw e;
    }
  };

  router.get('/status', handler(async (req, res) => res.json(await ai.status())));

  router.post('/summary', handler(async (req, res) => {
    const { errors, values } = validate([{ name: 'customer_id', label: 'Customer', type: 'integer', required: true }], req.body);
    if (Object.keys(errors).length) return fail(res, errors);
    const customer = db.prepare('SELECT id, name FROM customer WHERE id = ?').get(values.customer_id);
    if (!customer) return fail(res, { customer_id: 'Customer does not exist' });
    const reviews = data.customerReviews(db, customer.id);
    if (!reviews.length) return fail(res, { customer_id: 'This customer has no reviews yet, so there is nothing to summarize' });
    const summary = await ai.chat(data.summaryMessages(customer, reviews), { maxTokens: 250 });
    res.json({ customer, stats: data.reviewStats(reviews), reviews, summary });
  }));

  router.post('/draft', handler(async (req, res) => {
    const { errors, values } = validate([
      { name: 'notes', label: 'Notes', type: 'string', required: true, max: 1000 },
      { name: 'rating', label: 'Rating', type: 'integer', min: 1, max: 5 },
    ], req.body);
    if (Object.keys(errors).length) return fail(res, errors);
    const comment = await ai.chat(data.draftMessages(values), { maxTokens: 150, temperature: 0.4 });
    res.json({ comment });
  }));

  router.post('/ask', handler(async (req, res) => {
    const { errors, values } = validate([{ name: 'question', label: 'Question', type: 'string', required: true, max: 500 }], req.body);
    if (Object.keys(errors).length) return fail(res, errors);
    const history = data.cleanHistory(req.body && req.body.history);
    const answer = await ai.chat(data.askMessages(db, values.question, history), { maxTokens: 250, temperature: 0.2 });
    res.json({ answer });
  }));

  return router;
}

module.exports = { aiRouter };
