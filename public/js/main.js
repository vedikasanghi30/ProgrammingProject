import { api } from './api.js';
import { h, toast } from './ui.js';
import { ENTITY_UI } from './config.js';
import { dashboardView, entityView } from './views.js';
import { aiSummaryView, aiDraftView, aiAskView } from './aiViews.js';

const root = document.getElementById('app');
const nav = document.getElementById('nav-links');
let schemas = [];

// The three AI tabs, each with its own page.
const AI_TABS = [
  { key: 'ai-summary', icon: 'bi-person-lines-fill', label: 'Guest summary', view: aiSummaryView },
  { key: 'ai-draft', icon: 'bi-pencil-square', label: 'Review helper', view: aiDraftView },
  { key: 'ai-ask', icon: 'bi-chat-dots', label: 'Ask your data', view: aiAskView },
];

function renderNav(active) {
  const link = (href, icon, text, isActive) =>
    h('li', { class: 'nav-item' }, h('a', { class: `nav-link ${isActive ? 'active' : ''}`, href, dataset: { nav: href } }, h('i', { class: `bi ${icon} me-1` }), text));
  nav.replaceChildren(
    link('#/', 'bi-speedometer2', 'Dashboard', active === ''),
    ...schemas.map((s) => link(`#/${s.key}`, ENTITY_UI[s.key].icon, ENTITY_UI[s.key].plural, active === s.key)),
    h('li', { class: 'nav-divider d-none d-xl-block', 'aria-hidden': 'true' }),
    ...AI_TABS.map((t) => link(`#/${t.key}`, t.icon, t.label, active === t.key)));
}

async function route() {
  const key = location.hash.replace(/^#\/?/, '');
  renderNav(key);
  try {
    const schema = schemas.find((s) => s.key === key);
    const tab = AI_TABS.find((t) => t.key === key);
    if (key === '') await dashboardView(root, schemas);
    else if (schema) await entityView(root, schema, schemas);
    else if (tab) await tab.view(root);
    else location.hash = '#/';
  } catch (e) {
    console.error(e);
    toast('Something went wrong loading this page.', 'danger');
  }
}

async function start() {
  schemas = await api.schema();
  window.addEventListener('hashchange', route);
  route();
}
start();
