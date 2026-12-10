import { api } from './api.js';
import { h, toast } from './ui.js';
import { ENTITY_UI } from './config.js';
import { dashboardView, entityView } from './views.js';

const root = document.getElementById('app');
const nav = document.getElementById('nav-links');
let schemas = [];

function renderNav(active) {
  const link = (href, icon, text, isActive) =>
    h('li', { class: 'nav-item' }, h('a', { class: `nav-link ${isActive ? 'active' : ''}`, href, dataset: { nav: href } }, h('i', { class: `bi ${icon} me-1` }), text));
  nav.replaceChildren(
    link('#/', 'bi-speedometer2', 'Dashboard', active === ''),
    ...schemas.map((s) => link(`#/${s.key}`, ENTITY_UI[s.key].icon, ENTITY_UI[s.key].plural, active === s.key)));
}

async function route() {
  const key = location.hash.replace(/^#\/?/, '');
  renderNav(key);
  try {
    const schema = schemas.find((s) => s.key === key);
    if (key === '') await dashboardView(root, schemas);
    else if (schema) await entityView(root, schema, schemas);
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
