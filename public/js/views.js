import { api, ApiError } from './api.js';
import { h, stars, toast, modal, confirmDialog } from './ui.js';
import { buildForm } from './form.js';
import { ENTITY_UI } from './config.js';

export function emptyState(icon, text) {
  return h('div', { class: 'empty-state' }, h('i', { class: `bi ${icon}` }), h('p', { class: 'mt-2 mb-0' }, text));
}

// ---------- Dashboard ----------
export async function dashboardView(root, schemas) {
  const data = {};
  await Promise.all(schemas.map(async (s) => { data[s.key] = await api.list(s.key); }));
  const reviews = data.reviews;
  const avg = reviews.length ? (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1) : '–';

  const cards = schemas.map((s) => {
    const ui = ENTITY_UI[s.key];
    return h('div', { class: 'col-6 col-lg' },
      h('a', { class: 'card stat-card h-100', href: `#/${s.key}`, dataset: { stat: s.key } },
        h('div', { class: 'card-body d-flex align-items-center gap-3' },
          h('div', { class: 'stat-icon' }, h('i', { class: `bi ${ui.icon}` })),
          h('div', {}, h('div', { class: 'stat-value' }, data[s.key].length), h('div', { class: 'text-muted small' }, ui.plural)))));
  });

  // Average rating per hotel branch.
  const byBranch = new Map();
  for (const r of reviews) {
    const e = byBranch.get(r.hotel_branch_name) || { sum: 0, n: 0 };
    e.sum += r.rating; e.n += 1; byBranch.set(r.hotel_branch_name, e);
  }
  const branchRows = [...byBranch].map(([name, e]) => ({ name, avg: e.sum / e.n, n: e.n })).sort((a, b) => b.avg - a.avg);
  const recent = [...reviews].sort((a, b) => b.id - a.id).slice(0, 5);

  root.replaceChildren(
    h('div', { class: 'd-flex justify-content-between align-items-center mb-4' },
      h('div', {}, h('h1', { class: 'page-title h3 mb-1' }, 'Dashboard'),
        h('p', { class: 'text-muted mb-0' }, 'How your hotels rate their guests, at a glance.')),
      h('div', { class: 'text-end' }, h('div', { class: 'text-muted small' }, 'Average guest rating'),
        h('div', { class: 'fs-3 fw-bold', id: 'avg-rating' }, avg))),
    h('div', { class: 'row g-3 mb-4' }, cards),
    h('div', { class: 'row g-3' },
      h('div', { class: 'col-lg-5' }, h('div', { class: 'card h-100' },
        h('div', { class: 'card-header bg-white fw-semibold' }, 'Average rating by branch'),
        branchRows.length
          ? h('ul', { class: 'list-group list-group-flush' }, branchRows.map((b) =>
            h('li', { class: 'list-group-item d-flex justify-content-between align-items-center' },
              h('span', {}, b.name, h('span', { class: 'text-muted small ms-2' }, `${b.n} review${b.n === 1 ? '' : 's'}`)),
              h('span', {}, h('strong', { class: 'me-2' }, b.avg.toFixed(1)), stars(Math.round(b.avg))))))
          : emptyState('bi-bar-chart', 'No reviews yet'))),
      h('div', { class: 'col-lg-7' }, h('div', { class: 'card h-100' },
        h('div', { class: 'card-header bg-white fw-semibold' }, 'Latest reviews'),
        recent.length
          ? h('ul', { class: 'list-group list-group-flush' }, recent.map((r) =>
            h('li', { class: 'list-group-item' },
              h('div', { class: 'd-flex justify-content-between' },
                h('strong', {}, r.customer_name), stars(r.rating)),
              h('div', { class: 'text-muted small' }, `${r.hotel_branch_name} · reviewed by ${r.employee_name}`),
              r.comment ? h('div', { class: 'mt-1' }, r.comment) : null)))
          : emptyState('bi-star', 'No reviews yet')))));
}

// ---------- Entity list + add/edit/delete ----------
export async function entityView(root, schema, allSchemas) {
  const ui = ENTITY_UI[schema.key];
  let rows = await api.list(schema.key);
  let sort = { key: null, dir: 1 };
  let query = '';

  const tbody = h('tbody');
  const thead = h('thead');
  const tableWrap = h('div', { class: 'table-responsive' }, h('table', { class: 'table table-hover mb-0', id: 'entity-table' }, thead, tbody));
  const emptyBox = h('div');
  const count = h('span', { class: 'text-muted small', id: 'row-count' });

  const search = h('input', {
    type: 'search', class: 'form-control', placeholder: `Search ${ui.plural.toLowerCase()}…`, id: 'search',
    oninput: (e) => { query = e.target.value.trim().toLowerCase(); draw(); },
  });

  function cellText(r, c) { return r[c.key] == null ? '' : String(r[c.key]); }

  function draw() {
    thead.replaceChildren(h('tr', {},
      ui.columns.map((c) => h('th', {
        class: 'sortable', scope: 'col', dataset: { col: c.key },
        onclick: () => { sort = { key: c.key, dir: sort.key === c.key ? -sort.dir : 1 }; draw(); },
      }, c.label, sort.key === c.key ? h('i', { class: `bi ms-1 ${sort.dir === 1 ? 'bi-caret-up-fill' : 'bi-caret-down-fill'}` }) : null)),
      h('th', { class: 'text-end', scope: 'col' }, 'Actions')));

    let view = rows.filter((r) => !query || ui.columns.some((c) => cellText(r, c).toLowerCase().includes(query)));
    if (sort.key) {
      const col = ui.columns.find((c) => c.key === sort.key);
      const val = (r) => (col.sortValue ? col.sortValue(r) : r[col.key] ?? '');
      view = [...view].sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * sort.dir);
    }
    count.textContent = `${view.length} of ${rows.length}`;

    tbody.replaceChildren(...view.map((r) => h('tr', { dataset: { id: r.id } },
      ui.columns.map((c) => h('td', { class: c.cellClass || '', title: c.cellClass ? cellText(r, c) : null }, c.render ? c.render(r) : cellText(r, c))),
      h('td', { class: 'text-end text-nowrap' },
        h('button', { class: 'btn btn-sm btn-outline-secondary me-1', 'data-action': 'edit', 'aria-label': 'Edit', onclick: () => openForm(r) }, h('i', { class: 'bi bi-pencil' })),
        h('button', { class: 'btn btn-sm btn-outline-danger', 'data-action': 'delete', 'aria-label': 'Delete', onclick: () => remove(r) }, h('i', { class: 'bi bi-trash' }))))));

    emptyBox.replaceChildren(view.length ? '' : emptyState(ui.icon, rows.length ? 'No matches for your search.' : `No ${ui.plural.toLowerCase()} yet. Add the first one!`));
    tableWrap.hidden = view.length === 0;
  }

  async function reload() { rows = await api.list(schema.key); draw(); }

  async function remove(r) {
    const name = r.label || `#${r.id}`;
    if (!(await confirmDialog(`Delete ${ui.singular} “${name}”? This cannot be undone.`))) return;
    try {
      await api.remove(schema.key, r.id);
      toast(`${schema.label} deleted`);
      await reload();
    } catch (e) {
      if (e instanceof ApiError) toast(e.message, 'danger'); else throw e;
    }
  }

  async function openForm(record) {
    // Dropdown data for every foreign key on this form.
    const refTables = [...new Set(schema.fields.filter((f) => f.ref).map((f) => f.ref))];
    const refData = {};
    await Promise.all(refTables.map(async (t) => {
      const target = allSchemas.find((s) => s.table === t);
      refData[t] = await api.list(target.key);
    }));

    const form = buildForm(schema, ui, record, refData);
    const saveBtn = h('button', { type: 'submit', class: 'btn btn-brand', id: 'save', form: 'entity-form' }, record ? 'Save changes' : `Add ${ui.singular}`);
    const m = modal({
      title: record ? `Edit ${ui.singular}` : `Add ${ui.singular}`,
      body: form.el,
      footer: [h('button', { type: 'button', class: 'btn btn-light', 'data-bs-dismiss': 'modal' }, 'Cancel'), saveBtn],
    });

    form.el.addEventListener('submit', async (e) => {
      e.preventDefault();
      saveBtn.disabled = true;
      try {
        if (record) await api.update(schema.key, record.id, form.values());
        else await api.create(schema.key, form.values());
        m.hide();
        toast(`${schema.label} ${record ? 'updated' : 'added'}`);
        await reload();
      } catch (err) {
        if (err instanceof ApiError && err.errors) form.showErrors(err.errors);
        else if (err instanceof ApiError) toast(err.message, 'danger');
        else throw err;
      } finally {
        saveBtn.disabled = false;
      }
    });
    m.el.addEventListener('shown.bs.modal', () => form.el.querySelector('input, select, textarea, button')?.focus());
  }

  root.replaceChildren(
    h('div', { class: 'd-flex flex-wrap justify-content-between align-items-center gap-2 mb-3' },
      h('div', {}, h('h1', { class: 'page-title h3 mb-0' }, ui.plural), count),
      h('div', { class: 'd-flex gap-2' }, search,
        h('button', { class: 'btn btn-brand text-nowrap', id: 'add', onclick: () => openForm(null) }, h('i', { class: 'bi bi-plus-lg me-1' }), `Add ${ui.singular}`))),
    h('div', { class: 'card' }, tableWrap, emptyBox));
  draw();
}
