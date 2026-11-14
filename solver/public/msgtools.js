// Mass email / text and single email helpers, like Monday's Emails & Activities: saved messages (templates shared
// with the team), "Insert field" for merge tags ({first name}, {rep}, or any column such as {Debt Amount}), and
// "Send later" for a mass email or text. index.html draws them with SolverMsg.bar(m) / SolverMsg.later(m);
// the server fills the tags (email.js merge) and holds a scheduled blast until its time (blast.js).
(() => {
  'use strict';
  const A = () => window.SolverApp || {}, S = () => A().S || {};
  const api = (m, u, b) => window.KS.api(m, u, b);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const toast = m => (A().toast || alert)(m);
  const NOMERGE = /^(formula|button|file|files|board_relation|mirror|time_tracking|subtasks|dependency)$/;
  let list = null, loading = false, lastField = null;
  const css = document.createElement('style');
  css.textContent = `
  .mt-bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
  .mt-bar select.field-input { flex:1 1 170px; min-width:0; width:auto; }
  .mt-bar .btn { flex:none; }
  .mt-save { display:flex; flex-wrap:wrap; gap:8px; align-items:center; width:100%; }
  .mt-save input { flex:1 1 180px; min-width:0; }
  .mt-later { display:flex; flex-wrap:wrap; gap:8px; align-items:center; font-size:13px; color:var(--muted); width:100%; }
  .mt-later input[type="datetime-local"] { flex:0 1 230px; min-width:0; }
  .mt-later label { display:inline-flex; gap:6px; align-items:center; cursor:pointer; }
  body:has(.modal-wrap) .blast-pill { display:none; } /* a running or scheduled blast's bar never sits on top of an open window */`;
  document.head.appendChild(css);

  const chan = m => m.type === 'email' ? 'email' : m.channel === 'text' ? 'text' : 'email';
  const canSave = () => { const r = (S().me || {}).role; return r === 'admin' || r === 'member'; };
  function load(force) {
    if ((list && !force) || loading || !window.KS) return; loading = true;
    api('GET', '/api/blast/templates').then(l => { list = l || []; loading = false; if (S().modal && (S().modal.type === 'blast' || S().modal.type === 'email')) redraw(); }).catch(() => { list = list || []; loading = false; });
  }
  const modal = () => { const m = S().modal; return m && (m.type === 'blast' || m.type === 'email') ? m : null; };
  // redraw the layer but keep the caret where it was
  function redraw() {
    const ae = document.activeElement, id = ae && ae.id, s0 = ae && ae.selectionStart, s1 = ae && ae.selectionEnd;
    (A().renderLayer || (() => {}))();
    const f = id && document.getElementById(id); if (f && f !== document.activeElement) { f.focus({ preventScroll: true }); try { if (s0 != null) f.setSelectionRange(s0, s1); } catch (e) { /* not a text field */ } }
  }
  const fieldsOf = () => { const b = (A().board || (() => null))(); return ((b && b.columns) || []).filter(c => c.title && !NOMERGE.test(c.type)).map(c => c.title); };

  function bar(m) {
    load();
    const ch = chan(m), mine = (list || []).filter(t => t.channel === ch), picked = mine.find(t => t.id === m.mtPick);
    const fields = ['first name', 'name', 'rep', ...fieldsOf().filter(t => !/^(first name|name|rep)$/i.test(t.trim()))];
    const save = m.mtSave ? `<div class="mt-save"><input class="field-input" id="mt-name" maxlength="80" placeholder="Template name, e.g. First follow-up" value="${esc(m.mtName || (picked && picked.mine ? picked.name : ''))}"><button class="btn primary" data-mt="save-go" ${m.mtBusy ? 'disabled' : ''}>${m.mtBusy ? 'Saving…' : 'Save'}</button><button class="btn" data-mt="save-x">Cancel</button></div>` : '';
    return `<div class="mt-bar">
      <select class="field-input" data-mt="pick" aria-label="Use a saved message"><option value="">${list ? (mine.length ? 'Use a saved message…' : 'No saved messages yet') : 'Loading saved messages…'}</option>${mine.map(t => `<option value="${esc(t.id)}" ${t.id === m.mtPick ? 'selected' : ''}>${esc(t.name)}${t.by ? ' · ' + esc(t.by.split(/\s+/)[0]) : ''}</option>`).join('')}</select>
      <select class="field-input" data-mt="field" aria-label="Insert a field"><option value="">Insert field…</option>${fields.map(f => `<option value="${esc(f)}">{${esc(f)}}</option>`).join('')}</select>
      ${canSave() && !m.mtSave ? '<button class="btn" data-mt="save" title="Save this subject and message so the team can reuse it">Save as template</button>' : ''}
      ${picked && picked.canDelete && !m.mtSave ? `<button class="btn" data-mt="del">${m.mtDel === picked.id ? 'Click again to delete' : 'Delete template'}</button>` : ''}
      ${save}</div>${m.type === 'email' && /\{[^{}\n]{1,60}\}/.test((m.subject || '') + (m.text || '')) ? `<p class="rail-note" style="margin:0">Tags like {first name} are filled in for ${esc(String(((A().itemById || (() => null))(m.item) || {}).name || 'this lead').trim().split(/\s+/)[0])} when it sends.</p>` : ''}`;
  }
  // "Send later" for a mass email / text (a single email goes now)
  const pad = n => String(n).padStart(2, '0');
  const localVal = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  function later(m) {
    const min = localVal(Date.now() + 5 * 60e3), max = localVal(Date.now() + 30 * 864e5);
    return `<div class="mt-later"><label><input type="checkbox" data-mt="later-on" ${m.laterOn ? 'checked' : ''}> Send later</label>${m.laterOn ? `<input class="field-input" type="datetime-local" data-mt="later-at" min="${min}" max="${max}" value="${m.sendAt ? localVal(m.sendAt) : ''}" aria-label="Send at (your time)"><span>${m.sendAt ? 'your time' : 'pick a day and time'}</span>` : ''}</div>`;
  }

  document.addEventListener('focusin', e => { const t = e.target; if (t && /^(bl-subject|bl-text|em-subject|em-text)$/.test(t.id)) lastField = t.id; });
  document.addEventListener('change', e => {
    const t = e.target, k = t && t.dataset && t.dataset.mt, m = modal(); if (!k || !m) return;
    if (k === 'pick') {
      const tp = (list || []).find(x => x.id === t.value); m.mtPick = t.value || null; m.mtDel = null; if (!tp) return redraw();
      const pre = m.type === 'email' ? 'em' : 'bl', subj = document.getElementById(pre + '-subject'), txt = document.getElementById(pre + '-text');
      if (subj && tp.channel === 'email') { subj.value = tp.subject; subj.dispatchEvent(new Event('input', { bubbles: true })); }
      if (txt) { txt.value = tp.text; txt.dispatchEvent(new Event('input', { bubbles: true })); }
      m.subject = tp.channel === 'email' ? tp.subject : m.subject; m.text = tp.text; m.preview = null; redraw();
      return;
    }
    if (k === 'field') {
      const tag = '{' + t.value + '}'; t.value = ''; if (tag === '{}') return;
      const pre = m.type === 'email' ? 'em' : 'bl', id = lastField && lastField.startsWith(pre) ? lastField : pre + '-text', f = document.getElementById(id); if (!f || f.disabled) return;
      const s0 = f.selectionStart ?? f.value.length, s1 = f.selectionEnd ?? f.value.length;
      f.value = f.value.slice(0, s0) + tag + f.value.slice(s1); f.focus(); try { f.setSelectionRange(s0 + tag.length, s0 + tag.length); } catch (x) { /* ok */ }
      f.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (k === 'later-on') { m.laterOn = t.checked; if (!t.checked) m.sendAt = null; redraw(); return; }
    if (k === 'later-at') { const v = Date.parse(t.value); m.sendAt = isNaN(v) ? null : new Date(v).toISOString(); redraw(); }
  });
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-mt]'), m = modal(); if (!t || !m || t.tagName === 'SELECT' || t.tagName === 'INPUT') return;
    const k = t.dataset.mt, pre = m.type === 'email' ? 'em' : 'bl';
    const cur = () => { m.subject = (document.getElementById(pre + '-subject') || {}).value ?? m.subject; m.text = (document.getElementById(pre + '-text') || {}).value ?? m.text; };
    if (k === 'save') { cur(); m.mtSave = true; m.mtName = ''; redraw(); const n = document.getElementById('mt-name'); if (n) n.focus(); return; }
    if (k === 'save-x') { m.mtSave = false; redraw(); return; }
    if (k === 'save-go') {
      cur(); m.mtName = (document.getElementById('mt-name') || {}).value || '';
      if (!m.mtName.trim()) return toast('Give the template a name.');
      m.mtBusy = true; redraw();
      api('POST', '/api/blast/templates', { name: m.mtName, channel: chan(m), subject: m.subject || '', text: m.text || '' })
        .then(r => { m.mtBusy = false; m.mtSave = false; m.mtPick = r.id; toast(r.updated ? `Updated “${r.name}”` : `Saved “${r.name}”. The whole team can use it.`); list = null; load(true); redraw(); })
        .catch(err => { m.mtBusy = false; redraw(); toast(err.message); });
      return;
    }
    if (k === 'del') {
      const id = m.mtPick; if (!id) return;
      if (m.mtDel !== id) { m.mtDel = id; redraw(); return; }
      api('DELETE', '/api/blast/templates/' + encodeURIComponent(id)).then(() => { m.mtDel = null; m.mtPick = null; toast('Template deleted'); list = null; load(true); redraw(); }).catch(err => toast(err.message));
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'mt-name') { e.preventDefault(); const b = document.querySelector('[data-mt="save-go"]'); if (b) b.click(); } });
  window.SolverMsg = { bar, later, reload: () => load(true) };
})();
