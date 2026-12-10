// Small DOM helpers. Text is always set via textContent/createTextNode, never innerHTML.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function stars(n) {
  return h('span', { class: 'stars', 'aria-label': `${n} out of 5` },
    [1, 2, 3, 4, 5].map((i) => h('i', { class: `bi ${i <= n ? 'bi-star-fill' : 'bi-star-fill off'}` })));
}

export function toast(message, kind = 'success') {
  const el = h('div', { class: `toast align-items-center text-bg-${kind} border-0`, role: 'status' },
    h('div', { class: 'd-flex' },
      h('div', { class: 'toast-body' }, message),
      h('button', { type: 'button', class: 'btn-close btn-close-white me-2 m-auto', 'data-bs-dismiss': 'toast', 'aria-label': 'Close' })));
  document.getElementById('toasts').append(el);
  el.addEventListener('hidden.bs.toast', () => el.remove());
  new bootstrap.Toast(el, { delay: 4000 }).show();
}

// Shows a Bootstrap modal; resolves with whatever `onClose` is given via the returned handle.
export function modal({ title, body, footer, size = '' }) {
  const el = h('div', { class: 'modal fade', tabindex: '-1' },
    h('div', { class: `modal-dialog modal-dialog-centered ${size}` },
      h('div', { class: 'modal-content' },
        h('div', { class: 'modal-header' },
          h('h5', { class: 'modal-title' }, title),
          h('button', { type: 'button', class: 'btn-close', 'data-bs-dismiss': 'modal', 'aria-label': 'Close' })),
        h('div', { class: 'modal-body' }, body),
        footer ? h('div', { class: 'modal-footer' }, footer) : null)));
  document.body.append(el);
  const m = new bootstrap.Modal(el);
  el.addEventListener('hidden.bs.modal', () => { m.dispose(); el.remove(); });
  m.show();
  return { el, hide: () => m.hide() };
}

export function confirmDialog(message, confirmLabel = 'Delete') {
  return new Promise((resolve) => {
    let answered = false;
    const done = (v) => { answered = true; resolve(v); m.hide(); };
    const m = modal({
      title: 'Please confirm',
      body: h('p', { class: 'mb-0' }, message),
      footer: [
        h('button', { type: 'button', class: 'btn btn-light', 'data-bs-dismiss': 'modal' }, 'Cancel'),
        h('button', { type: 'button', class: 'btn btn-danger', id: 'confirm-yes', onclick: () => done(true) }, confirmLabel),
      ],
    });
    m.el.addEventListener('hidden.bs.modal', () => { if (!answered) resolve(false); });
  });
}
