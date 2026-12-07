// Solver.ca board Filter and Sort windows, like Monday's: conditions on any column (is / is not / contains / empty /
// before / after / greater than…, relative dates like "this week" or "next 7 days"), joined with AND or OR, and
// several sort levels. The page keeps the state in S.adv ({ match, rules }) and S.sort ({ col, dir, then: [...] });
// visibleItems() applies them with KSViewFilters, and "Save as view" keeps them in the view.
(() => {
  'use strict';
  const A = () => window.SolverApp || {}, S = () => A().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const splitList = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
  const SKIP = new Set(['formula', 'button', 'doc', 'file', 'subitems']);
  const DATE_TOKENS = [['TODAY', 'Today'], ['YESTERDAY', 'Yesterday'], ['TOMORROW', 'Tomorrow'], ['THIS_WEEK', 'This week'], ['LAST_WEEK', 'Last week'], ['NEXT_WEEK', 'Next week'],
    ['THIS_MONTH', 'This month'], ['LAST_MONTH', 'Last month'], ['NEXT_MONTH', 'Next month'], ['LAST_7_DAYS', 'Past 7 days'], ['NEXT_7_DAYS', 'Next 7 days'], ['LAST_30_DAYS', 'Past 30 days'], ['NEXT_30_DAYS', 'Next 30 days'],
    ['PAST', 'Overdue (before today)'], ['FUTURE', 'Upcoming (after today)']];
  const OPS = {
    text: [['contains', 'contains'], ['not_contains', "doesn't contain"], ['any', 'is'], ['starts', 'starts with'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
    choice: [['any', 'is'], ['not_any', 'is not'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
    group: [['any', 'is'], ['not_any', 'is not']],
    date: [['any', 'is'], ['not_any', 'is not'], ['lt', 'is before'], ['gt', 'is after'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
    number: [['any', '='], ['gt', '>'], ['gte', '≥'], ['lt', '<'], ['lte', '≤'], ['between', 'between'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
    checkbox: [['any', 'is']],
  };

  const cols = b => [{ id: 'name', title: 'Item name', type: 'text' }, { id: '__group', title: 'Group', type: 'group' }, ...(b.columns || []).filter(c => !SKIP.has(c.type))];
  const colOf = (b, id) => cols(b).find(c => c.id === id);
  const kind = c => !c ? 'text' : c.type === 'group' ? 'group' : ['status', 'dropdown', 'person'].includes(c.type) ? 'choice' : ['date', 'number', 'checkbox'].includes(c.type) ? c.type : 'text';
  const noValue = op => op === 'empty' || op === 'not_empty';
  // a rule counts once it can match something: empty / not empty, or a value filled in
  const ready = r => !!r && !!r.col && (noValue(r.op) || ((r.values || []).filter(v => String(v).trim() !== '').length >= (r.op === 'between' ? 2 : 1)));
  const adv = () => { const s = S(); if (!s.adv || !Array.isArray(s.adv.rules)) s.adv = { match: 'and', rules: [] }; return s.adv; };
  const active = () => adv().rules.filter(ready);
  // as a view filter (KSViewFilters.matches): AND rules sit in `rules`; OR ones are one group
  function asView() {
    const rs = active(); if (!rs.length) return null;
    return adv().match === 'or' && rs.length > 1 ? { rules: [], groups: [{ match: 'or', rules: rs }], match: 'and' } : { rules: rs };
  }
  function choices(b, c) {
    if (c.type === 'group') return (b.groups || []).map(g => [g.id, g.name]);
    if (c.type === 'status') {
      const used = new Set((S().items || []).map(i => String((i.values || {})[c.id] ?? '')));
      return (c.labels || []).filter(l => l.label && String(l.label).trim() !== '(blank)' || used.has(l.id)).map(l => [l.id, l.label || '(blank)', l.color]);
    }
    const seen = new Set(c.type === 'dropdown' ? (c.options || []) : []);
    (S().items || []).forEach(i => splitList((i.values || {})[c.id]).forEach(v => seen.add(v)));
    const list = [...seen].sort((x, y) => x.localeCompare(y, undefined, { sensitivity: 'base' })).map(v => [v, v]);
    return c.type === 'person' ? [['@me', 'Me'], ...list] : list;
  }

  // ---------- window ----------
  let root = null, mode = null, back = null;
  function shell(html, label) {
    if (!root) {
      root = document.createElement('div'); root.id = 'advf'; document.body.appendChild(root);
      root.addEventListener('click', onClick); root.addEventListener('change', onChange); root.addEventListener('input', onInput);
      const ae = document.activeElement; back = ae && ae !== document.body ? ae : null;
    }
    root.innerHTML = `<div class="modal-wrap" data-advx="bg"><div class="modal advf-modal" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1">${html}</div></div>`;
  }
  function close() { if (root) { root.remove(); root = null; } mode = null; if (back && back.isConnected) back.focus({ preventScroll: true }); back = null; }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && root) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
  const apply = () => { const s = S(); s.shown = {}; if (A().render) A().render(); };

  function valueEditor(b, r, k) {
    const c = colOf(b, r.col), K = kind(c), v = r.values || [];
    if (!c || noValue(r.op)) return '';
    if (K === 'choice' || K === 'group') {
      const opts = choices(b, c);
      if (!opts.length) return '<span class="advf-note">Nothing on this board yet</span>';
      return `<div class="advf-opts">${opts.map(([id, label, color]) => `<label class="pop-check"><input type="checkbox" data-advv="${k}" value="${esc(id)}" ${v.includes(id) ? 'checked' : ''}>${color ? `<span class="sw" style="background:${esc(color)}"></span>` : ''}${esc(label)}</label>`).join('')}</div>`;
    }
    if (K === 'checkbox') return `<select class="kbd-select" data-advset="${k}" aria-label="Value"><option value="true" ${v[0] !== 'false' ? 'selected' : ''}>checked</option><option value="false" ${v[0] === 'false' ? 'selected' : ''}>not checked</option></select>`;
    if (K === 'date') {
      const exact = v[0] && /^\d{4}-\d\d-\d\d$/.test(v[0]);
      return `<select class="kbd-select" data-advdate="${k}" aria-label="When">${DATE_TOKENS.map(([t, l]) => `<option value="${t}" ${v[0] === t ? 'selected' : ''}>${l}</option>`).join('')}<option value="__exact" ${exact ? 'selected' : ''}>Exact date…</option></select>${exact ? `<input type="date" class="search advf-in" data-advtext="${k}" data-i="0" value="${esc(v[0])}" aria-label="Date">` : ''}`;
    }
    if (K === 'number') {
      const inp = i => `<input class="search advf-in" inputmode="decimal" data-advtext="${k}" data-i="${i}" value="${esc(v[i] || '')}" placeholder="${i ? 'and' : 'Value'}" aria-label="${i ? 'Up to' : 'Value'}">`;
      return r.op === 'between' ? inp(0) + inp(1) : inp(0);
    }
    return `<input class="search advf-in" data-advtext="${k}" data-i="0" value="${esc(v[0] || '')}" placeholder="Value" aria-label="Value">`;
  }
  function drawFilter() {
    const b = A().board && A().board(); if (!b) return close();
    const a = adv(); if (!a.rules.length) a.rules.push({ col: '', op: 'any', values: [] });
    const colSel = (r, k) => `<select class="kbd-select" data-advcol="${k}" aria-label="Column"><option value="">Column…</option>${cols(b).map(c => `<option value="${esc(c.id)}" ${c.id === r.col ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select>`;
    const opSel = (r, k) => { const c = colOf(b, r.col); if (!c) return ''; return `<select class="kbd-select" data-advop="${k}" aria-label="Condition">${OPS[kind(c)].map(([o, l]) => `<option value="${o}" ${o === r.op ? 'selected' : ''}>${l}</option>`).join('')}</select>`; };
    const join = k => k === 0 ? '<span class="advf-join">Where</span>' : k === 1 ? `<select class="kbd-select advf-join" data-advmatch aria-label="Match"><option value="and" ${a.match !== 'or' ? 'selected' : ''}>And</option><option value="or" ${a.match === 'or' ? 'selected' : ''}>Or</option></select>` : `<span class="advf-join">${a.match === 'or' ? 'Or' : 'And'}</span>`;
    const n = active().length, s = S();
    const others = Object.values(s.filters || {}).filter(v => v && v.length).length + (s.person ? 1 : 0);
    shell(`<h3>Filter</h3>
      <p class="advf-sub">Show only the items that match ${a.rules.length > 1 ? (a.match === 'or' ? '<b>any</b>' : '<b>all</b>') + ' of these' : 'this'}.${others ? ` Also on: ${others} quick filter${others === 1 ? '' : 's'} from the column menus or the person picker.` : ''}</p>
      <div class="advf-rules">${a.rules.map((r, k) => `<div class="advf-rule">${join(k)}${colSel(r, k)}${opSel(r, k)}<div class="advf-val">${valueEditor(b, r, k)}</div><button class="btn advf-x" data-advx="del" data-k="${k}" aria-label="Remove this condition" title="Remove">✕</button></div>`).join('')}</div>
      <div class="form-row"><button class="btn" data-advx="add">+ Add condition</button><span class="spacer"></span><span class="advf-note" data-advcount>${shownText()}</span>${n || a.rules.length > 1 ? '<button class="btn" data-advx="clear">Clear all</button>' : ''}<button class="btn primary" data-advx="close">Done</button></div>`, 'Filter');
  }
  const shownText = () => { const c = document.getElementById('item-count'); return c ? esc(c.textContent) : ''; };
  function drawSort() {
    const b = A().board && A().board(); if (!b) return close();
    const s = S(), lv = root && root._lv ? root._lv : s.sort ? [{ col: s.sort.col, dir: s.sort.dir }, ...(s.sort.then || [])] : [];
    if (!lv.length) lv.push({ col: '', dir: 'asc' });
    const sc = [{ id: 'name', title: 'Item name' }, ...(b.columns || []).filter(c => !['button', 'doc', 'file', 'subitems'].includes(c.type))];
    shell(`<h3>Sort</h3><p class="advf-sub">Sort by the first column, then by the next ones when values tie.</p>
      <div class="advf-rules">${lv.map((l, k) => `<div class="advf-rule"><span class="advf-join">${k ? 'Then by' : 'Sort by'}</span><select class="kbd-select" data-advscol="${k}" aria-label="Sort column"><option value="">Column…</option>${sc.map(c => `<option value="${esc(c.id)}" ${c.id === l.col ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select><select class="kbd-select" data-advsdir="${k}" aria-label="Direction"><option value="asc" ${l.dir !== 'desc' ? 'selected' : ''}>Ascending ↑</option><option value="desc" ${l.dir === 'desc' ? 'selected' : ''}>Descending ↓</option></select><button class="btn advf-x" data-advx="sdel" data-k="${k}" aria-label="Remove this sort" title="Remove">✕</button></div>`).join('')}</div>
      <div class="form-row">${lv.length < 4 ? '<button class="btn" data-advx="sadd">+ Add sort</button>' : ''}<span class="spacer"></span>${s.sort ? '<button class="btn" data-advx="sclear">Clear sort</button>' : ''}<button class="btn primary" data-advx="close">Done</button></div>`, 'Sort');
    root._lv = lv;
  }
  const redraw = () => { if (mode === 'filter') drawFilter(); else if (mode === 'sort') drawSort(); };
  function setSort(lv) {
    const ok = lv.filter(l => l.col); const s = S();
    s.sort = ok.length ? { col: ok[0].col, dir: ok[0].dir || 'asc', ...(ok.length > 1 ? { then: ok.slice(1).map(l => ({ col: l.col, dir: l.dir || 'asc' })) } : {}) } : null;
    apply();
  }
  function open(m) {
    const s = S(); if (s.modal && s.modal.type === 'board-sheet') { s.modal = null; if (A().renderLayer) A().renderLayer(); }
    s.pop = null; mode = m; if (root) root._lv = null; redraw();
    const f = root && root.querySelector('.advf-modal'); if (f) f.focus({ preventScroll: true });
  }

  function onClick(e) {
    const t = e.target.closest('[data-advx]'); if (!t) return;
    const a = adv(), k = +t.dataset.k;
    switch (t.dataset.advx) {
      case 'bg': if (e.target === t) close(); return;
      case 'close': close(); return;
      case 'add': a.rules.push({ col: '', op: 'any', values: [] }); redraw(); { const sels = root.querySelectorAll('[data-advcol]'); const l = sels[sels.length - 1]; if (l) l.focus(); } return;
      case 'del': a.rules.splice(k, 1); apply(); redraw(); return;
      case 'clear': a.rules = []; a.match = 'and'; apply(); redraw(); return;
      // the rows on screen live in root._lv, so an empty "then by" row stays while you pick its column
      case 'sadd': { const lv = root._lv.slice(); lv.push({ col: '', dir: 'asc' }); root._lv = lv; drawSort(); const all = root.querySelectorAll('[data-advscol]'); if (all.length) all[all.length - 1].focus(); return; }
      case 'sdel': { const lv = root._lv.slice(); lv.splice(k, 1); root._lv = lv; setSort(lv); drawSort(); return; }
      case 'sclear': root._lv = null; S().sort = null; apply(); drawSort(); return;
    }
  }
  function onChange(e) {
    const t = e.target, a = adv(), b = A().board && A().board(); if (!b) return;
    if (t.matches('[data-advmatch]')) { a.match = t.value === 'or' ? 'or' : 'and'; apply(); redraw(); return; }
    if (t.dataset.advcol != null) { const r = a.rules[+t.dataset.advcol]; if (!r) return; r.col = t.value; const c = colOf(b, r.col); r.op = OPS[kind(c)][0][0]; r.values = kind(c) === 'checkbox' ? ['true'] : kind(c) === 'date' ? ['TODAY'] : []; apply(); redraw(); return; }
    if (t.dataset.advop != null) { const r = a.rules[+t.dataset.advop]; if (!r) return; r.op = t.value; if (noValue(r.op)) r.values = []; else if (r.op !== 'between') r.values = (r.values || []).slice(0, 1); apply(); redraw(); return; }
    if (t.dataset.advv != null) { const r = a.rules[+t.dataset.advv]; if (!r) return; const vs = new Set(r.values || []); t.checked ? vs.add(t.value) : vs.delete(t.value); r.values = [...vs]; apply(); count(); return; }
    if (t.dataset.advset != null) { const r = a.rules[+t.dataset.advset]; if (!r) return; r.values = [t.value]; apply(); return; }
    if (t.dataset.advdate != null) { const r = a.rules[+t.dataset.advdate]; if (!r) return; if (t.value === '__exact') { const d = new Date(), p = n => String(n).padStart(2, '0'); r.values = [`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`]; } else r.values = [t.value]; apply(); redraw(); return; }
    if (t.dataset.advtext != null && t.type === 'date') { textIn(t); return; }
    if (t.dataset.advscol != null || t.dataset.advsdir != null) {
      const lv = [...root.querySelectorAll('.advf-rule')].map(row => ({ col: row.querySelector('[data-advscol]').value, dir: row.querySelector('[data-advsdir]').value }));
      root._lv = lv; setSort(lv); return;
    }
  }
  let tmr = null;
  function textIn(t) { const r = adv().rules[+t.dataset.advtext]; if (!r) return; const vs = (r.values || []).slice(); vs[+t.dataset.i || 0] = t.value; r.values = vs; clearTimeout(tmr); tmr = setTimeout(() => { apply(); count(); }, 180); }
  // "12 of 40 items" next to Done, kept current without redrawing (so typing keeps its place)
  function count() { const el = root && root.querySelector('[data-advcount]'); if (el) el.innerHTML = shownText(); }
  function onInput(e) { if (e.target.dataset.advtext != null) textIn(e.target); }

  // the page's own buttons (toolbar, phone board sheet) open these
  document.addEventListener('click', e => { const t = e.target.closest('[data-adv]'); if (!t || (root && root.contains(t))) return; e.preventDefault(); e.stopPropagation(); open(t.dataset.adv === 'sort' ? 'sort' : 'filter'); }, true);

  const css = document.createElement('style');
  css.textContent = `
  #advf .advf-modal { width: min(720px, 100%); gap: 12px; }
  #advf .advf-sub, #advf .advf-note { color: var(--muted); font-size: 13px; margin: 0; }
  #advf .advf-rules { display: flex; flex-direction: column; gap: 10px; }
  #advf .advf-rule { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
  #advf .advf-join { min-width: 64px; font-size: 13px; color: var(--muted); padding-top: 8px; }
  #advf select.advf-join { padding-top: 0; color: inherit; }
  #advf .advf-rule > .kbd-select { max-width: 200px; }
  #advf .advf-val { flex: 1 1 200px; min-width: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  #advf .advf-in { width: 140px; flex: 1 1 120px; min-width: 0; }
  #advf .advf-val > .kbd-select { flex: 1 1 160px; min-width: 0; max-width: 100%; box-sizing: border-box; }
  #advf .advf-opts { display: flex; flex-direction: column; max-height: 180px; overflow-y: auto; width: 100%; border: 1px solid var(--line); border-radius: 10px; padding: 4px; }
  #advf .advf-x { padding: 6px 10px; }
  #advf .form-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  #advf .spacer { flex: 1; }
  @media (max-width: 780px) {
    #advf .modal-wrap { place-items: end stretch; padding: 0; }
    #advf .advf-modal { width: 100%; max-height: 88vh; border-radius: 22px 22px 0 0; padding-bottom: max(18px, env(safe-area-inset-bottom)); }
    #advf .advf-rule > .kbd-select { max-width: none; flex: 1 1 40%; }
    #advf .advf-join { min-width: 0; width: 100%; padding-top: 0; }
    #advf select.advf-join { width: auto; }
    #advf .advf-x { margin-left: auto; }
  }`;
  document.head.appendChild(css);

  // index.html asks these
  window.KSAdvFilter = {
    count: () => active().length,
    // does this item pass the Filter window's conditions?
    matcher(b, ctx) { const v = asView(); if (!v || !window.KSViewFilters) return null; return i => KSViewFilters.matches(v, b, i, ctx); },
    // add the conditions to a view being saved: { rules, groups, match }
    addTo(view) {
      const rs = active(); if (!rs.length) return view;
      if (adv().match !== 'or' || rs.length === 1) { view.rules = [...(view.rules || []), ...rs]; return view; }
      const g = { match: 'or', rules: rs.map(r => ({ ...r })) };
      if (view.groups && view.groups.length && view.match === 'or') { // the base view ORs its groups: they become one OR group (when that means the same) so ours is ANDed with it
        if (!view.groups.every(x => x.match === 'or' || (x.rules || []).length <= 1)) { view.note = 'The “Or” conditions from the Filter window could not be combined with this view’s own filters, so they were not saved.'; return view; }
        view.groups = [{ match: 'or', rules: view.groups.flatMap(x => x.rules || []) }, g];
      } else view.groups = [...(view.groups || []), g];
      view.match = 'and'; return view;
    },
    reset() { const s = S(); s.adv = { match: 'and', rules: [] }; },
    open, close,
    sortLevels: () => { const s = S(); return s.sort ? 1 + (s.sort.then || []).length : 0; },
  };
})();
