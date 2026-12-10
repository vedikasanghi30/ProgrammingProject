import { h } from './ui.js';

// Builds a form for one entity from its /api/schema definition.
// refData: { <table>: rows[] } used to fill foreign-key dropdowns.
// Returns { el, values(), showErrors(errors) }.
export function buildForm(schema, ui, record, refData) {
  const controls = {}; // field name -> { el, get, set }
  const feedback = {}; // field name -> invalid-feedback element
  const widgets = ui.widgets || {};
  const filters = ui.filters || {};
  const autofill = ui.autofill || {};

  const form = h('form', { novalidate: true, id: 'entity-form' });

  for (const f of schema.fields) {
    const id = `f-${f.name}`;
    let control;

    if (f.ref) control = selectControl(f, id, refData[f.ref] || []);
    else if (widgets[f.name] === 'stars') control = starControl(f, id);
    else if (widgets[f.name] === 'textarea') control = simpleControl(h('textarea', { class: 'form-control', id, name: f.name, rows: 3 }));
    else if (f.type === 'date') control = simpleControl(h('input', { class: 'form-control', id, name: f.name, type: 'date' }));
    else if (f.type === 'integer') control = simpleControl(h('input', { class: 'form-control', id, name: f.name, type: 'number', step: 1 }));
    else control = simpleControl(h('input', { class: 'form-control', id, name: f.name, type: 'text', autocomplete: 'off' }));

    controls[f.name] = control;
    feedback[f.name] = h('div', { class: 'invalid-feedback', id: `err-${f.name}` });
    form.append(h('div', { class: 'mb-3' },
      h('label', { class: 'form-label', for: id },
        f.label, ' ',
        f.required ? h('span', { class: 'required-mark', title: 'Required' }, '*') : h('span', { class: 'text-muted small' }, '(optional)')),
      control.el,
      feedback[f.name]));
  }

  function simpleControl(el) {
    return { el, get: () => el.value, set: (v) => { el.value = v ?? ''; }, markInvalid: (on) => el.classList.toggle('is-invalid', on) };
  }

  function selectControl(f, id, rows) {
    const el = h('select', { class: 'form-select', id, name: f.name });
    const control = {
      el, rows,
      get: () => el.value,
      set: (v) => { el.value = v == null ? '' : String(v); },
      markInvalid: (on) => el.classList.toggle('is-invalid', on),
      setOptions(visible, placeholder) {
        const current = el.value;
        el.replaceChildren(h('option', { value: '' }, placeholder));
        for (const r of visible) el.append(h('option', { value: String(r.id) }, r.label));
        el.value = visible.some((r) => String(r.id) === current) ? current : '';
      },
    };
    control.setOptions(rows, `Select ${f.label.toLowerCase()}…`);
    return control;
  }

  function starControl(f, id) {
    let value = '';
    const wrap = h('div', { class: 'star-input', id, role: 'radiogroup', 'aria-label': f.label });
    const buttons = [1, 2, 3, 4, 5].map((n) => h('button', {
      type: 'button', 'aria-label': `${n} star${n > 1 ? 's' : ''}`, dataset: { value: String(n) },
      onclick: () => control.set(n),
    }, h('i', { class: 'bi bi-star-fill' })));
    wrap.append(...buttons);
    const control = {
      el: wrap,
      get: () => value,
      set(v) {
        value = v == null ? '' : String(v);
        buttons.forEach((b, i) => b.classList.toggle('on', value !== '' && i < Number(value)));
      },
      markInvalid: (on) => wrap.classList.toggle('is-invalid', on),
    };
    return control;
  }

  // Narrow dependent dropdowns (e.g. a stay list limited to the chosen customer).
  function refresh() {
    for (const [name, rule] of Object.entries(filters)) {
      const control = controls[name];
      const parent = controls[rule.by];
      if (!control || !parent) continue;
      const parentLabel = schema.fields.find((x) => x.name === rule.by).label.toLowerCase();
      const fieldLabel = schema.fields.find((x) => x.name === name).label.toLowerCase();
      if (!parent.get()) {
        control.setOptions([], `Select a ${parentLabel} first`);
      } else {
        const visible = control.rows.filter((r) => String(r[rule.column]) === parent.get());
        control.setOptions(visible, visible.length ? `Select ${fieldLabel}…` : `No ${fieldLabel} available for this ${parentLabel}`);
      }
    }
  }

  for (const [name, control] of Object.entries(controls)) {
    if (!control.rows) continue;
    control.el.addEventListener('change', () => {
      const rule = autofill[name];
      if (rule && control.get()) {
        const row = control.rows.find((r) => String(r.id) === control.get());
        if (row && controls[rule.target]) controls[rule.target].set(row[rule.column]);
      }
      refresh();
    });
  }

  // Initial values (edit mode), then apply dependent filtering without losing them.
  if (record) {
    for (const f of schema.fields) controls[f.name].set(record[f.name]);
  }
  refresh();
  if (record) for (const f of schema.fields) controls[f.name].set(record[f.name]);

  return {
    el: form,
    values() {
      const out = {};
      for (const f of schema.fields) {
        const v = controls[f.name].get();
        out[f.name] = v === '' ? null : f.type === 'integer' ? Number(v) : v;
      }
      return out;
    },
    showErrors(errors = {}) {
      for (const f of schema.fields) {
        const msg = errors[f.name];
        controls[f.name].markInvalid(Boolean(msg));
        feedback[f.name].textContent = msg || '';
      }
      const first = schema.fields.find((f) => errors[f.name]);
      if (first) controls[first.name].el.focus?.();
    },
  };
}
