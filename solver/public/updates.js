// Solver.ca item updates, like Monday's update thread: like, reply, edit or delete your own, pin to the top,
// @mention a teammate with a pick list, and a Files tab with every file on the item (file columns + update attachments).
// Each change is one small server op ({ $upd: [...] } on the item, see applyUpdateOps in server.js), done as the person
// clicking, so two people working the same lead never overwrite each other. Viewers only read; guests may like, reply
// and edit/delete their own; pinning is for members and admins; an admin may delete anyone's update.
(() => {
  'use strict';
  const A = () => window.SolverApp || {};
  const st = () => A().S || {};
  const esc = s => (A().esc ? A().esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const when = t => (A().fmtTime ? A().fmtTime(t) : String(t || ''));
  const U = { reply: null, edit: null, menu: null, del: null, box: { key: '', value: '', focus: false } }; // what's open in the thread
  const keyOf = u => String((u && (u.id || u.mid)) || '');
  const canAct = () => { const S = st(); return !!(S.canWrite || S.isGuest); };
  const isAdmin = () => { const S = st(); return !!(S.isOwner || (S.me && S.me.role === 'admin')); };
  const team = () => (st().team || []).filter(u => u && u.name && !u.disabled);
  const nameOf = id => { const S = st(); if (id === S.uid) return 'You'; const p = team().find(u => u.id === id); return p ? p.name : ''; };

  // @Jan or @Jan Smith: highlighted when it names a teammate (the server notifies the same people)
  function richText(text) {
    const people = team(), norm = s => String(s || '').toLowerCase().replace(/['’]s$/, '').replace(/[.'’-]+$/, '');
    return esc(text).replace(/(^|[\s(>])@([\p{L}][\p{L}'’.\-]*)(?:(\s)([\p{L}][\p{L}'’.\-]*))?/gu, (m, pre, a, sp, b2) => {
      if (b2 && people.some(u => norm(u.name) === norm(a + ' ' + b2))) return `${pre}<span class="u-at">@${a} ${b2}</span>`;
      if (people.some(u => norm(u.name) === norm(a) || norm(u.name).split(' ')[0] === norm(a))) return `${pre}<span class="u-at">@${a}</span>${sp ? sp + b2 : ''}`;
      return m;
    });
  }
  const likeBtn = (iid, uk, rk, likes) => {
    const S = st(), l = Array.isArray(likes) ? likes : [], on = l.includes(S.uid), names = l.map(nameOf).filter(Boolean);
    const tip = l.length ? (names.length === l.length ? names.join(', ') : `${l.length} ${l.length === 1 ? 'person' : 'people'}`) + ' liked this' : 'Like';
    if (!canAct()) return l.length ? `<span class="u-act is-static" title="${esc(tip)}">👍 ${l.length}</span>` : '';
    return `<button class="u-act${on ? ' on' : ''}" data-act="upd-like" data-item="${esc(iid)}" data-u="${esc(uk)}"${rk ? ` data-r="${esc(rk)}"` : ''} aria-pressed="${on}" title="${esc(tip)}">👍 ${on ? 'Liked' : 'Like'}${l.length ? ` · ${l.length}` : ''}</button>`;
  };
  const editBox = (iid, uk, rk, text) => `<div class="u-editbox"><textarea class="upd-box" data-box="edit" data-item="${esc(iid)}" data-u="${esc(uk)}"${rk ? ` data-r="${esc(rk)}"` : ''} aria-label="Edit ${rk ? 'reply' : 'update'}">${esc(text)}</textarea>
    <div class="form-row"><button class="btn primary" data-act="upd-save" data-item="${esc(iid)}" data-u="${esc(uk)}"${rk ? ` data-r="${esc(rk)}"` : ''}>Save</button><button class="btn" data-act="upd-cancel">Cancel</button></div></div>`;
  const delBtn = (iid, uk, rk) => { const k = uk + '|' + (rk || ''); return `<button class="u-act danger" data-act="upd-del" data-item="${esc(iid)}" data-u="${esc(uk)}"${rk ? ` data-r="${esc(rk)}"` : ''}>${U.del === k ? 'Click again to delete' : 'Delete'}</button>`; };
  const files = u => (u.files || []).length ? `<div class="file-cell" style="flex-wrap:wrap;padding:0;min-height:0">${u.files.map(f => safe(f.url) ? `<span class="file-chip" style="padding-right:10px"><a href="${esc(f.url)}" target="_blank" rel="noopener" title="${esc(f.name)}" ${String(f.url).startsWith('/api/files/') ? 'download' : ''}>📎 ${esc(f.name)}</a></span>` : `<span class="file-chip" style="padding-right:10px">📎 ${esc(f.name)}</span>`).join('')}</div>` : '';
  const safe = u => { const x = String(u || '').trim(); return /^https?:\/\/[^\s]+$/i.test(x) || /^\/api\/files\/[^\s]*$/.test(x) ? x : ''; };

  function reply(iid, uk, rp) {
    const S = st(), rk = keyOf(rp), mine = rp.by && rp.by === S.uid, ek = uk + '|' + rk;
    const body = U.edit === ek ? editBox(iid, uk, rk, rp.text) : `<div class="u-text">${richText(rp.text)}</div>`;
    const acts = rk && U.edit !== ek ? [likeBtn(iid, uk, rk, rp.likes), mine && canAct() ? `<button class="u-act" data-act="upd-edit" data-u="${esc(uk)}" data-r="${esc(rk)}">Edit</button>` : '', (mine && canAct()) || (isAdmin() && !rp.mid) ? delBtn(iid, uk, rk) : ''].join('') : '';
    return `<div class="update u-reply"><div class="u-meta">${rp.by ? `<b data-uid="${esc(rp.by)}">${esc(rp.byName || 'Someone')}</b>` : `<b>${esc(rp.byName || 'Someone')}</b>`}<span>${esc(when(rp.at))}${rp.editedAt ? ' · edited' : ''}</span></div>${body}${acts ? `<div class="u-acts">${acts}</div>` : ''}</div>`;
  }
  function one(iid, u) {
    const S = st(), uk = keyOf(u), mine = u.by && u.by === S.uid, ek = uk + '|';
    const body = U.edit === ek ? editBox(iid, uk, '', u.text) : (u.text ? `<div class="u-text">${richText(u.text)}</div>` : '');
    const canMenu = uk && canAct() && (S.canWrite || mine);
    const menu = U.menu === uk && canMenu ? `<div class="u-menu" role="group" aria-label="Update options">${S.canWrite ? `<button class="u-act" data-act="upd-pin" data-item="${esc(iid)}" data-u="${esc(uk)}">📌 ${u.pinned ? 'Unpin' : 'Pin to top'}</button>` : ''}${mine && u.text ? `<button class="u-act" data-act="upd-edit" data-u="${esc(uk)}">✏️ Edit</button>` : ''}${mine || isAdmin() ? delBtn(iid, uk, '') : ''}</div>` : '';
    const acts = uk && U.edit !== ek ? `<div class="u-acts">${likeBtn(iid, uk, '', u.likes)}${canAct() ? `<button class="u-act" data-act="upd-reply" data-u="${esc(uk)}" aria-expanded="${U.reply === uk}">↩ Reply</button>` : ''}${canMenu ? `<button class="u-act u-more" data-act="upd-menu" data-u="${esc(uk)}" aria-expanded="${U.menu === uk}" aria-label="More options" title="More">⋯</button>` : ''}</div>${menu}` : '';
    const rbox = U.reply === uk && canAct() ? `<div class="u-replybox"><textarea class="upd-box" data-box="reply" data-item="${esc(iid)}" data-u="${esc(uk)}" placeholder="Write a reply. Type @ to mention a teammate." aria-label="Reply"></textarea><div class="form-row"><button class="btn primary" data-act="upd-send-reply" data-item="${esc(iid)}" data-u="${esc(uk)}">Reply</button><button class="btn" data-act="upd-cancel">Cancel</button></div></div>` : '';
    return `<div class="update${u.pinned ? ' is-pinned' : ''}">${u.pinned ? '<div class="u-pin">📌 Pinned to top</div>' : ''}<div class="u-meta">${u.by && u.by !== 'automation' ? `<b data-uid="${esc(u.by)}">${esc(u.byName || 'Someone')}</b>` : `<b>${esc(u.byName || 'Someone')}</b>`}<span>${esc(when(u.at))}${u.editedAt ? ' · edited' : ''}</span></div>${body}${files(u)}${acts}${(u.replies || []).length ? `<div class="u-replies">${u.replies.map(rp => reply(iid, uk, rp)).join('')}</div>` : ''}${rbox}</div>`;
  }
  // newest first, pinned ones on top (like Monday)
  function list(b, i) {
    const all = (i.updates || []).slice().reverse();
    return [...all.filter(u => u && u.pinned), ...all.filter(u => u && !u.pinned)].map(u => one(i.id, u)).join('');
  }

  // ---------- changes: shown at once, then sent as one op; the server's copy comes back over the live feed ----------
  function send(iid, o, local) {
    const app = A(), it = app.itemById && app.itemById(iid); if (!it || !app.patchItem) return;
    try { if (local) { const x = JSON.parse(JSON.stringify(it.updates || [])); local(x); it.updates = x; } } catch (e) {}
    app.renderLayer(); if (app.fillNames) app.fillNames();
    return app.patchItem(iid, { $upd: [o] }, { guest: true });
  }
  const find = (list, uk) => list.find(u => keyOf(u) === uk);
  const target = (list, uk, rk) => { const u = find(list, uk); return !u ? null : rk ? (u.replies || []).find(r => keyOf(r) === rk) : u; };
  const boxVal = sel => { const el = document.querySelector(sel); return el ? el.value : ''; };
  function onAct(a, t) {
    if (!/^upd-/.test(a)) return false;
    const S = st(), d = t.dataset, uk = d.u || '', rk = d.r || '', iid = d.item || S.openItem;
    const redraw = () => { A().renderLayer(); if (A().fillNames) A().fillNames(); };
    switch (a) {
      case 'upd-like': {
        const it = A().itemById(iid), tg = it && target(it.updates || [], uk, rk); if (!tg) return true;
        const on = (tg.likes || []).includes(S.uid);
        send(iid, { op: on ? 'unlike' : 'like', id: uk, ...(rk ? { rid: rk } : {}) }, l => { const x = target(l, uk, rk); if (!x) return; const s = new Set(x.likes || []); if (on) s.delete(S.uid); else s.add(S.uid); x.likes = [...s]; });
        return true;
      }
      case 'upd-reply': U.reply = U.reply === uk ? null : uk; U.menu = null; U.box = { key: 'reply|' + uk, value: '', focus: U.reply === uk }; redraw(); return true;
      case 'upd-menu': U.menu = U.menu === uk ? null : uk; U.del = null; redraw(); return true;
      case 'upd-cancel': U.reply = null; U.edit = null; U.box = { key: '', value: '', focus: false }; redraw(); return true;
      case 'upd-edit': { const it = A().itemById(S.openItem), tg = it && target(it.updates || [], uk, rk); if (!tg) return true; U.edit = uk + '|' + rk; U.menu = null; U.box = { key: 'edit|' + uk + '|' + rk, value: tg.text || '', focus: true }; redraw(); return true; }
      case 'upd-send-reply': {
        const text = boxVal(`.upd-box[data-box="reply"][data-u="${CSS.escape(uk)}"]`).trim(); if (!text) { A().toast('Write a reply first.'); return true; }
        const r = { id: 'tmp' + Date.now(), at: new Date().toISOString(), by: S.uid, byName: (S.me && S.me.name) || '', text };
        U.reply = null; U.box = { key: '', value: '', focus: false };
        // shown at once; the saved copy (with its real id) comes back over the live feed, or a failed save reloads the item
        send(iid, { op: 'reply', id: uk, text }, l => { const x = find(l, uk); if (x) x.replies = [...(x.replies || []), r]; });
        return true;
      }
      case 'upd-save': {
        const text = boxVal(`.upd-box[data-box="edit"][data-u="${CSS.escape(uk)}"]${rk ? `[data-r="${CSS.escape(rk)}"]` : ':not([data-r])'}`).trim();
        if (!text) { A().toast('An update can’t be empty. Delete it instead.'); return true; }
        U.edit = null; U.box = { key: '', value: '', focus: false };
        send(iid, { op: 'edit', id: uk, ...(rk ? { rid: rk } : {}), text }, l => { const x = target(l, uk, rk); if (x) { x.text = text; x.editedAt = new Date().toISOString(); } });
        return true;
      }
      case 'upd-del': {
        const k = uk + '|' + rk; if (U.del !== k) { U.del = k; redraw(); return true; }
        U.del = null; U.menu = null;
        send(iid, { op: 'delete', id: uk, ...(rk ? { rid: rk } : {}) }, l => { if (rk) { const x = find(l, uk); if (x) x.replies = (x.replies || []).filter(r => keyOf(r) !== rk); } else { const n = l.findIndex(u => keyOf(u) === uk); if (n >= 0) l.splice(n, 1); } });
        A().toast(rk ? 'Reply deleted' : 'Update deleted');
        return true;
      }
      case 'upd-pin': {
        const it = A().itemById(iid), x = it && find(it.updates || [], uk); if (!x) return true; const on = !x.pinned; U.menu = null;
        send(iid, { op: on ? 'pin' : 'unpin', id: uk }, l => { const y = find(l, uk); if (y) { if (on) y.pinned = true; else delete y.pinned; } });
        A().toast(on ? 'Pinned to the top' : 'Unpinned');
        return true;
      }
    }
    return false;
  }

  // a reply or edit being typed survives a redraw (someone else changing the lead, a live update)
  document.addEventListener('input', e => { const t = e.target; if (t && t.classList && t.classList.contains('upd-box')) U.box = { key: boxKey(t), value: t.value, focus: true }; mention(t); }, true);
  document.addEventListener('focusin', e => { const t = e.target; if (t && t.classList && t.classList.contains('upd-box')) { U.box.key = boxKey(t); U.box.focus = true; } else if (t && !(t.classList && t.classList.contains('drawer'))) U.box.focus = false; if (!(t && t.matches && t.matches('#update-text, .upd-box'))) hidePop(); }, true);
  const boxKey = t => t.dataset.box === 'edit' ? 'edit|' + t.dataset.u + '|' + (t.dataset.r || '') : 'reply|' + t.dataset.u;
  function afterLayer() {
    const S = st(); if (!S.openItem) { U.reply = U.edit = U.menu = U.del = null; return; }
    const box = document.querySelector('#layer .drawer .upd-box'); if (!box || !U.box.key || boxKey(box) !== U.box.key) return;
    if (U.box.value && box.value !== U.box.value) box.value = U.box.value;
    if (U.box.focus && document.activeElement !== box) { box.focus({ preventScroll: true }); const n = box.value.length; try { box.setSelectionRange(n, n); } catch (e) {} if (!box.dataset.seen) { box.dataset.seen = '1'; box.scrollIntoView({ block: 'nearest' }); } }
  }
  let lastItem = null;
  function resetFor(S) { if (S.openItem !== lastItem) { lastItem = S.openItem; U.reply = U.edit = U.menu = U.del = null; U.box = { key: '', value: '', focus: false }; } }

  // ---------- @mention pick list (update box, replies, edits) ----------
  let pop = null, pick = null; // pick: { el, start, end, list, k }
  function hidePop() { if (pop) { pop.remove(); pop = null; } pick = null; }
  function mention(t) {
    if (!t || !t.matches || !t.matches('#update-text, .upd-box')) return;
    const pos = t.selectionStart, before = t.value.slice(0, pos), m = /(^|[\s(])@([\p{L}'’.\-]*(?: [\p{L}'’.\-]*)?)$/u.exec(before);
    if (!m) { hidePop(); return; }
    const q = m[2].toLowerCase(), me = st().uid;
    const list = team().filter(u => u.id !== me && (!q || u.name.toLowerCase().startsWith(q) || u.name.toLowerCase().split(/\s+/).some(w => w.startsWith(q)))).slice(0, 6);
    if (!list.length) { hidePop(); return; }
    pick = { el: t, start: pos - m[2].length - 1, end: pos, list, k: 0 };
    draw();
  }
  function draw() {
    if (!pick) return;
    if (!pop) { pop = document.createElement('div'); pop.className = 'u-mention'; pop.setAttribute('role', 'listbox'); pop.setAttribute('aria-label', 'Mention a teammate'); document.body.appendChild(pop);
      pop.addEventListener('mousedown', e => { const b = e.target.closest('[data-k]'); if (!b) return; e.preventDefault(); pick.k = +b.dataset.k; choose(); }); }
    pop.innerHTML = pick.list.map((u, k) => `<div class="u-m-opt${k === pick.k ? ' on' : ''}" role="option" aria-selected="${k === pick.k}" data-k="${k}"><span class="u-m-av">${esc(u.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase())}</span>${esc(u.name)}</div>`).join('');
    const r = pick.el.getBoundingClientRect(), h = pop.offsetHeight || 200, below = r.bottom + 4 + h < innerHeight - 8;
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - 268)) + 'px';
    pop.style.top = (below ? r.bottom + 4 : Math.max(8, r.top - h - 4)) + 'px';
  }
  function choose() {
    if (!pick) return; const { el, start, end, list, k } = pick, u = list[k]; if (!u) return hidePop();
    const ins = '@' + u.name + ' '; el.value = el.value.slice(0, start) + ins + el.value.slice(end);
    const c = start + ins.length; el.focus(); try { el.setSelectionRange(c, c); } catch (e) {}
    if (el.classList.contains('upd-box')) U.box = { key: boxKey(el), value: el.value, focus: true };
    hidePop();
  }
  document.addEventListener('keydown', e => {
    if (!pick || e.target !== pick.el) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); pick.k = (pick.k + (e.key === 'ArrowDown' ? 1 : -1) + pick.list.length) % pick.list.length; draw(); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); choose(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hidePop(); }
  }, true);
  addEventListener('resize', hidePop); document.addEventListener('scroll', e => { if (pick && !(pop && pop.contains(e.target))) draw(); }, true);

  // ---------- Files tab: every file on the item, from its file columns and its updates ----------
  const isFileCol = c => !!c && (c.type === 'file' || c.source === 'file');
  function colFiles(v) {
    if (Array.isArray(v)) return v.filter(f => f && safe(f.url)).map(f => ({ name: f.name || 'File', url: safe(f.url) }));
    const s = String(v || '').trim(); if (!s) return [];
    return s.split(/,\s*(?=https?:\/\/)/).map(safe).filter(Boolean).map(url => { let name = url; try { name = decodeURIComponent(new URL(url).pathname.split('/').pop() || url); } catch (e) {} return { name, url }; });
  }
  function allFiles(b, i) {
    const out = [];
    for (const c of (b.columns || []).filter(isFileCol)) for (const f of colFiles((i.values || {})[c.id])) out.push({ ...f, from: c.title });
    for (const u of (i.updates || []).slice().reverse()) for (const f of u.files || []) if (safe(f.url)) out.push({ name: f.name || 'File', url: safe(f.url), from: `Update · ${u.byName || 'Someone'} · ${when(u.at)}`, at: u.at });
    return out;
  }
  const IMG = /\.(png|jpe?g|gif|webp|heic|bmp)(\?|$)/i;
  function filesBody(b, i) {
    const fs = allFiles(b, i);
    if (!fs.length) return '<p class="rail-note">No files yet. Attach one to an update or a file column.</p>';
    const ext = f => esc((/\.([a-z0-9]{1,4})(\?|$)/i.exec(f.name) || [, 'file'])[1].toUpperCase());
    return `<div class="u-files">${fs.map(f => { const own = f.url.startsWith('/api/files/'); return `<a class="u-file" href="${esc(f.url)}" target="_blank" rel="noopener" ${own ? 'download' : ''} title="${esc(f.name)}">${IMG.test(f.name) || IMG.test(f.url) ? `<span class="u-f-thumb" aria-hidden="true" style="background-image:url('${esc(f.url.replace(/['\\()]/g, encodeURIComponent))}')">${ext(f)}</span>` : `<span class="u-f-ic" aria-hidden="true">${ext(f)}</span>`}<span class="u-f-name">${esc(f.name)}</span><span class="u-f-from">${esc(f.from)}</span></a>`; }).join('')}</div>`;
  }

  const css = document.createElement('style');
  css.textContent = `
.update.is-pinned { border-color: color-mix(in srgb, var(--fg) 28%, transparent); }
.u-pin { font-size: 11px; color: var(--muted); font-weight: 600; letter-spacing: .02em; }
.u-at { font-weight: 600; color: var(--fg); background: var(--accent-soft); border-radius: 5px; padding: 0 3px; }
.u-acts, .u-menu { display: flex; flex-wrap: wrap; gap: 2px 4px; margin-top: 2px; }
.u-menu { padding-top: 4px; border-top: 1px dashed var(--line); }
.u-act { font: inherit; font-size: 12px; color: var(--muted); background: none; border: 0; border-radius: 8px; padding: 6px 8px; min-height: 32px; cursor: pointer; }
.u-act:hover, .u-act:focus-visible { background: var(--accent-soft); color: var(--fg); }
.u-act.on { color: var(--fg); font-weight: 600; }
.u-act.danger { color: var(--danger); }
.u-act.is-static { cursor: default; display: inline-flex; align-items: center; }
.u-replies { display: flex; flex-direction: column; gap: 6px; margin: 4px 0 0 14px; padding-left: 10px; border-left: 2px solid var(--line); }
.update.u-reply { margin: 0; padding: 8px 10px; }
.update .update.u-reply + .update.u-reply { margin-top: 0; }
.u-replybox, .u-editbox { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; }
.u-replybox textarea, .u-editbox textarea { width: 100%; min-height: 64px; resize: vertical; font: inherit; color: var(--fg); background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-sm); padding: 8px 10px; box-sizing: border-box; }
.u-mention { position: fixed; z-index: 90; width: 260px; max-width: calc(100vw - 16px); background: var(--solid, #111); color: var(--fg); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow); padding: 4px; }
.u-m-opt { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px; cursor: pointer; font-size: 14px; }
.u-m-opt.on, .u-m-opt:hover { background: var(--accent-soft); }
.u-m-av { width: 24px; height: 24px; border-radius: 50%; display: inline-grid; place-items: center; font-size: 10px; font-weight: 700; background: var(--accent-soft); flex: none; }
.u-files { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.u-file { display: flex; flex-direction: column; gap: 4px; padding: 8px; border: 1px solid var(--line); border-radius: var(--r-sm); color: var(--fg); text-decoration: none; min-width: 0; }
.u-file:hover { background: var(--accent-soft); }
.u-f-thumb, .u-f-ic { height: 90px; border-radius: 8px; background: var(--accent-soft) center/cover no-repeat; display: grid; place-items: center; font-weight: 700; font-size: 13px; color: var(--muted); }
.u-f-name { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.u-f-from { font-size: 11px; color: var(--muted); overflow-wrap: anywhere; line-height: 1.35; }
`;
  document.head.appendChild(css);

  window.SolverUpdates = { list: (b, i) => { resetFor(st()); return list(b, i); }, files: allFiles };
  const reg = () => window.SolverExt && window.SolverExt.register({
    onAct,
    afterLayer,
    drawerTabs(b, i) { const n = allFiles(b, i).length; return n ? [['files', `Files · ${n}`]] : []; },
    drawerBody(tab, b, i) { return tab === 'files' ? `<div>${filesBody(b, i)}</div>` : null; },
  });
  reg();
})();
