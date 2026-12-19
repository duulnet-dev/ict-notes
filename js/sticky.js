/* 윈도우 포스트잇 (Ctrl+Alt+M): 메모장의 메모를 늘 위에 띄워 두고 바로 적고 고칩니다 */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const list = $('#sList');
  const pref = Object.assign({ skin: 'paper', top: true }, JSON.parse(localStorage.getItem('ict-sticky') || '{}'));
  const keep = () => localStorage.setItem('ict-sticky', JSON.stringify(pref));
  let editing = null; // 고치는 중인 메모 id

  function applyPref() {
    document.body.className = 'skin-' + pref.skin;
    $('#sTop').setAttribute('aria-pressed', String(pref.top));
    document.querySelectorAll('[data-skin]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.skin === pref.skin)));
    Desk.invoke('set_on_top', { on: pref.top });
  }

  const short = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const ordered = () => Store.memos().slice().sort((a, b) => (b.pinned - a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

  function render() {
    if (editing) return; // 적는 중에는 화면을 바꾸지 않아요
    const ms = ordered();
    list.innerHTML = ms.length ? ms.map((m) => {
      const lines = (m.text || '').split('\n'); const first = lines.shift() || '';
      return `<article class="s-item${m.pinned ? ' pinned' : ''}" data-id="${m.id}"><b>${Desk.linkify(esc(first))}</b>${lines.length ? '\n' + Desk.linkify(esc(lines.join('\n'))) : ''}
<div class="meta"><span>${short(m.updatedAt)}</span><span class="sp"></span>
<button type="button" class="ib" data-act="pin" aria-pressed="${!!m.pinned}" title="${m.pinned ? '고정 풀기' : '맨 위에 고정'}" aria-label="고정"><svg viewBox="0 0 24 24"><path d="M9 3h6l-1 6 3 3v2H7v-2l3-3zM12 14v7"/></svg></button>
<button type="button" class="ib" data-act="del" title="휴지통으로" aria-label="휴지통으로"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button></div></article>`;
    }).join('') : '<div class="s-empty">아직 메모가 없어요.<br>위 칸에 적고 Enter를 누르세요.</div>';
  }

  function startEdit(item) {
    const m = Store.post(item.dataset.id); if (!m) return;
    editing = m.id;
    item.innerHTML = `<textarea aria-label="메모 고치기">${esc(m.text || '')}</textarea><div class="meta"><span>Esc·바깥 클릭 = 저장</span></div>`;
    const ta = item.querySelector('textarea');
    const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
    fit(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
    ta.addEventListener('input', fit);
    const done = () => {
      if (editing !== m.id) return;
      editing = null;
      const v = ta.value.replace(/\s+$/, '');
      if (v !== (m.text || '')) Store.updateMemo(m.id, { text: v });
      render();
    };
    ta.addEventListener('blur', done);
    ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); ta.blur(); } });
  }

  list.addEventListener('click', (e) => {
    const item = e.target.closest('.s-item'); if (!item || editing) return;
    const act = e.target.closest('[data-act]');
    if (act) {
      const m = Store.post(item.dataset.id);
      if (act.dataset.act === 'pin') Store.updateMemo(m.id, { pinned: !m.pinned });
      else if (act.dataset.act === 'del') { Store.trashPosts([m.id]); UI.toast('휴지통으로 옮겼어요.'); }
      render(); return;
    }
    if (e.target.closest('a[href]')) return; // 링크는 Desk.catchLinks가 브라우저로 엽니다
    startEdit(item);
  });

  const box = $('#sNew');
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      const v = box.value.trim(); if (!v) return;
      Store.newMemo(v); box.value = ''; render();
    }
  });

  $('#sTop').onclick = () => { pref.top = !pref.top; keep(); applyPref(); };
  $('#sSkin').onclick = (e) => { e.stopPropagation(); $('#sSkins').hidden = !$('#sSkins').hidden; };
  $('#sSkins').onclick = (e) => { const b = e.target.closest('[data-skin]'); if (!b) return; pref.skin = b.dataset.skin; keep(); applyPref(); $('#sSkins').hidden = true; };
  document.addEventListener('click', (e) => { if (!e.target.closest('#sSkins,#sSkin')) $('#sSkins').hidden = true; });
  $('#sOpen').onclick = () => Desk.invoke('open_main', { hash: '#/memo' });
  $('#sClose').onclick = () => Desk.invoke('hide_me');
  Desk.catchLinks();

  // 비밀번호를 켜 두었으면 포스트잇도 열 때마다 묻습니다
  let locked = false;
  async function guard() {
    if (locked || !Store.state.settings.pinHash) return;
    locked = true; await Lock.unlock(); locked = false; render();
  }
  let wasHidden = false;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { wasHidden = true; Store.save(true); if (Store.state.settings.pinHash) list.innerHTML = ''; }
    else if (wasHidden) { wasHidden = false; guard(); }
  });

  Store.load().then(async () => {
    applyPref();
    await guard();
    render();
    Store.onChange((info) => { if (info && info.external) render(); });
  });
})();
