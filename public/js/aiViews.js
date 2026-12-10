import { api, ai, ApiError } from './api.js';
import { h, stars, toast } from './ui.js';
import { micButton } from './speech.js';

// ---------- shared pieces ----------
function header(title, subtitle) {
  return h('div', { class: 'mb-3' },
    h('h1', { class: 'page-title h3 mb-1' }, h('i', { class: 'bi bi-stars me-2 text-warning' }), title),
    h('p', { class: 'text-muted mb-0' }, subtitle));
}

// Tells the user up front if the local model isn't running.
function statusBanner() {
  const box = h('div', { id: 'ai-status' });
  ai.status().then((s) => {
    box.replaceChildren(s.available
      ? h('div', { class: 'text-muted small mb-3' }, h('i', { class: 'bi bi-cpu me-1' }), `Runs locally on your computer with ${s.model}. Your data never leaves this machine.`)
      : h('div', { class: 'alert alert-warning', role: 'alert', id: 'ai-offline' },
        h('strong', {}, 'The AI model is not available. '), s.reason || '',
        h('div', { class: 'small mt-1' }, 'Once Ollama is running, reload this page.')));
  }).catch(() => {});
  return box;
}

function errorMessage(e) {
  if (e instanceof ApiError) return e.errors ? Object.values(e.errors)[0] : e.message;
  return 'Something went wrong. Please try again.';
}

// Runs an AI request with a loading state on the button and an error box on failure.
async function run({ button, label, out, task }) {
  button.disabled = true;
  const original = [...button.childNodes];
  button.replaceChildren(h('span', { class: 'spinner-border spinner-border-sm me-2', 'aria-hidden': 'true' }), label);
  out.replaceChildren(h('div', { class: 'text-muted', id: 'ai-loading' }, 'Thinking… a local model can take 10–30 seconds.'));
  try {
    await task();
  } catch (e) {
    out.replaceChildren(h('div', { class: 'alert alert-danger mb-0', role: 'alert', id: 'ai-error' }, errorMessage(e)));
  } finally {
    button.disabled = false;
    button.replaceChildren(...original);
  }
}

function aiBadge() {
  return h('span', { class: 'badge text-bg-light border ms-2', title: 'Written by a language model; check it before relying on it' }, 'AI-generated');
}

// ---------- Tab 1: guest summary ----------
export async function aiSummaryView(root) {
  const customers = await api.list('customers');
  const select = h('select', { class: 'form-select', id: 'ai-customer', 'aria-label': 'Customer' },
    h('option', { value: '' }, 'Select a customer…'),
    customers.map((c) => h('option', { value: String(c.id) }, c.label)));
  const out = h('div', { class: 'mt-4', id: 'ai-result', 'aria-live': 'polite' });
  const go = h('button', { class: 'btn btn-brand text-nowrap', id: 'ai-go', type: 'button' }, 'Summarize guest');

  go.addEventListener('click', () => {
    if (!select.value) { out.replaceChildren(h('div', { class: 'alert alert-danger mb-0', id: 'ai-error' }, 'Customer is required')); return; }
    run({
      button: go, label: 'Summarizing…', out,
      task: async () => {
        const r = await ai.summary(Number(select.value));
        out.replaceChildren(
          h('div', { class: 'row g-3 mb-3' },
            chip('Reviews', r.stats.count, 'chip-count'),
            chip('Average', h('span', {}, `${r.stats.average} `, stars(Math.round(r.stats.average))), 'chip-average'),
            chip('Lowest', `${r.stats.lowest} ★`), chip('Highest', `${r.stats.highest} ★`)),
          h('div', { class: 'card mb-3' },
            h('div', { class: 'card-header bg-white fw-semibold' }, `Profile of ${r.customer.name}`, aiBadge()),
            h('div', { class: 'card-body ai-text', id: 'ai-summary-text' }, r.summary)),
          h('div', { class: 'card' },
            h('div', { class: 'card-header bg-white fw-semibold' }, 'Reviews this is based on'),
            h('ul', { class: 'list-group list-group-flush' }, r.reviews.map((rv) =>
              h('li', { class: 'list-group-item' },
                h('div', { class: 'd-flex justify-content-between' }, h('strong', {}, rv.hotel_branch_name), stars(rv.rating)),
                h('div', { class: 'text-muted small' }, `${rv.start_date} → ${rv.end_date} · reviewed by ${rv.employee_name}`),
                rv.comment ? h('div', { class: 'mt-1' }, rv.comment) : null)))));
      },
    });
  });

  root.replaceChildren(
    header('Guest summary', 'Pick a guest and get a short profile written from all of their reviews.'),
    statusBanner(),
    h('div', { class: 'card' }, h('div', { class: 'card-body' },
      h('label', { class: 'form-label', for: 'ai-customer' }, 'Customer'),
      h('div', { class: 'd-flex gap-2 flex-wrap' }, h('div', { class: 'flex-grow-1' }, select), go))),
    out);

  function chip(label, value, id) {
    return h('div', { class: 'col-6 col-md-3' }, h('div', { class: 'card h-100' }, h('div', { class: 'card-body py-2' },
      h('div', { class: 'text-muted small' }, label), h('div', { class: 'fs-5 fw-bold', id }, value))));
  }
}

// ---------- Tab 2: review helper ----------
export async function aiDraftView(root) {
  let rating = '';
  const notes = h('textarea', { class: 'form-control', id: 'draft-notes', rows: 4, maxlength: 1000, placeholder: 'e.g. Left the room tidy, checked out on time, but was loud after 11pm twice.' });
  const out = h('div', { class: 'mt-4', id: 'ai-result', 'aria-live': 'polite' });
  const go = h('button', { class: 'btn btn-brand', id: 'ai-go', type: 'button' }, h('i', { class: 'bi bi-magic me-1' }), 'Draft review');

  const starBtns = [1, 2, 3, 4, 5].map((n) => h('button', {
    type: 'button', 'aria-label': `${n} star${n > 1 ? 's' : ''}`, dataset: { value: String(n) },
    onclick: () => setRating(rating === String(n) ? '' : String(n)),
  }, h('i', { class: 'bi bi-star-fill' })));
  function setRating(v) {
    rating = v;
    starBtns.forEach((b, i) => b.classList.toggle('on', v !== '' && i < Number(v)));
  }

  go.addEventListener('click', () => {
    if (!notes.value.trim()) { out.replaceChildren(h('div', { class: 'alert alert-danger mb-0', id: 'ai-error' }, 'Notes is required')); return; }
    run({
      button: go, label: 'Drafting…', out,
      task: async () => {
        const body = { notes: notes.value };
        if (rating) body.rating = Number(rating);
        const r = await ai.draft(body);
        const draft = h('textarea', { class: 'form-control', id: 'draft-out', rows: 4 }, r.comment);
        draft.value = r.comment;
        out.replaceChildren(h('div', { class: 'card' },
          h('div', { class: 'card-header bg-white fw-semibold' }, 'Draft review comment', aiBadge()),
          h('div', { class: 'card-body' }, draft,
            h('div', { class: 'd-flex gap-2 mt-3 align-items-center' },
              h('button', { class: 'btn btn-outline-secondary', id: 'draft-copy', type: 'button',
                onclick: async () => {
                  try { await navigator.clipboard.writeText(draft.value); toast('Copied. Paste it into the review form.'); }
                  catch { draft.select(); toast('Press Ctrl+C to copy the selected text.', 'warning'); }
                } }, h('i', { class: 'bi bi-clipboard me-1' }), 'Copy'),
              h('a', { class: 'btn btn-link', href: '#/reviews' }, 'Go to reviews'),
              h('span', { class: 'text-muted small ms-auto' }, 'You can edit the draft before using it.')))));
      },
    });
  });

  root.replaceChildren(
    header('Review helper', 'Type or speak rough notes about a guest and get a polished review comment.'),
    statusBanner(),
    h('div', { class: 'card' }, h('div', { class: 'card-body' },
      h('label', { class: 'form-label' }, 'Rating ', h('span', { class: 'text-muted small' }, '(optional)')),
      h('div', { class: 'star-input mb-3', role: 'group', 'aria-label': 'Rating' }, starBtns),
      h('label', { class: 'form-label', for: 'draft-notes' }, 'Your notes'),
      h('div', { class: 'd-flex gap-2 align-items-start' }, h('div', { class: 'flex-grow-1' }, notes), micButton(() => notes)),
      h('div', { class: 'mt-3' }, go))),
    out);
}

// ---------- Tab 3: ask your data ----------
const EXAMPLES = [
  'Which branch has the lowest average rating?',
  'Which guests have been rated 2 or below?',
  'Which employee gives the highest ratings?',
];

export async function aiAskView(root) {
  const history = []; // turns sent back to the server for follow-up questions
  const log = h('div', { class: 'chat-log', id: 'chat-log', 'aria-live': 'polite' });
  const input = h('input', { class: 'form-control', id: 'ask-input', type: 'text', maxlength: 500, placeholder: 'Ask about your guests, branches or employees…', autocomplete: 'off' });
  const send = h('button', { class: 'btn btn-brand text-nowrap', id: 'ask-go', type: 'button' }, h('i', { class: 'bi bi-send me-1' }), 'Ask');
  const empty = h('div', { class: 'empty-state', id: 'chat-empty' }, h('i', { class: 'bi bi-chat-dots' }), h('p', { class: 'mt-2 mb-0' }, 'Ask a question about your data, or try an example below.'));
  log.append(empty);

  const bubble = (role, text, id) => {
    empty.remove();
    const el = h('div', { class: `chat-bubble ${role}`, id }, text);
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  };

  async function ask(question) {
    question = question.trim();
    if (!question || send.disabled) return;
    input.value = '';
    bubble('user', question);
    const pending = bubble('assistant pending', 'Thinking… a local model can take 10–30 seconds.');
    send.disabled = true;
    try {
      const r = await ai.ask({ question, history });
      history.push({ role: 'user', content: question }, { role: 'assistant', content: r.answer });
      pending.className = 'chat-bubble assistant';
      pending.textContent = r.answer;
    } catch (e) {
      pending.className = 'chat-bubble error';
      pending.textContent = errorMessage(e);
    } finally {
      send.disabled = false;
      log.scrollTop = log.scrollHeight;
      input.focus();
    }
  }

  send.addEventListener('click', () => ask(input.value));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(input.value); } });

  root.replaceChildren(
    header('Ask your data', 'Ask questions in plain English about branches, guests, employees and reviews.'),
    statusBanner(),
    h('div', { class: 'card' },
      h('div', { class: 'card-body' }, log),
      h('div', { class: 'card-footer bg-white' },
        h('div', { class: 'd-flex flex-wrap gap-2 mb-2' }, EXAMPLES.map((q) =>
          h('button', { type: 'button', class: 'btn btn-sm btn-outline-secondary example-q', onclick: () => ask(q) }, q))),
        h('div', { class: 'd-flex gap-2' }, input, micButton(() => input), send),
        h('div', { class: 'd-flex justify-content-between mt-2' },
          h('span', { class: 'text-muted small' }, 'Answers come from a snapshot of your data and can be wrong, so double-check important numbers.'),
          h('button', { type: 'button', class: 'btn btn-link btn-sm p-0', id: 'chat-clear',
            onclick: () => { history.length = 0; log.replaceChildren(empty); } }, 'Clear chat')))));
}
