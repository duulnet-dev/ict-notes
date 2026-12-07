/* 메모장: 글자만 적는 짧은 메모를 카드로 모아 봅니다 (빠른 메모, 색, 고정, 중요, 정보, 휴지통) */
(function () {
  const { esc, $, $$ } = UI;
  const COLORS = {
    paper: ['기본', '#FBF8F2'], green: ['연두', '#E8EFDA'], yellow: ['노랑', '#F7EFC6'], orange: ['살구', '#F5E1CB'],
    pink: ['분홍', '#F3DDE0'], purple: ['보라', '#E5E1F1'], blue: ['하늘', '#DCE8F1'], gray: ['회색', '#E6E2DA'],
  };
  const P = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    star: P('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>'),
    palette: P('<path d="M12 3a9 9 0 100 18c1.1 0 1.6-.8 1.3-1.7-.4-1.1.2-2.3 1.4-2.3H17a4 4 0 004-4c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>'),
    pin: P('<path d="M9 3h6l-1 6 3 3v2H7v-2l3-3zM12 14v7"/>'),
    info: P('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'),
    trash: P('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    close: P('<path d="M6 6l12 12M18 6L6 18"/>'),
    grid: P('<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>'),
    list: P('<path d="M5 6h14M5 12h14M5 18h14"/>'),
    memo: P('<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8 9h8M8 13h5"/>'),
  };
  const view = { filter: 'all', sort: 'updated', layout: 'grid', q: '' };
  try { Object.assign(view, JSON.parse(localStorage.getItem('ict-memo-view') || '{}'), { q: '' }); } catch (e) { /* 없으면 기본값 */ }
  const keepView = () => { try { localStorage.setItem('ict-memo-view', JSON.stringify({ filter: view.filter, sort: view.sort, layout: view.layout })); } catch (e) { /* 저장 못 해도 괜찮아요 */ } };

  function sorted(list, sort) {
    const by = sort === 'created' ? (a, b) => b.createdAt.localeCompare(a.createdAt)
      : sort === 'old' ? (a, b) => a.createdAt.localeCompare(b.createdAt)
      : (a, b) => b.updatedAt.localeCompare(a.updatedAt);
    return list.slice().sort((a, b) => (b.pinned - a.pinned) || by(a, b));
  }
  function fmtFull(iso) { return `${UI.fmtLong(iso)} ${UI.fmtTime(iso)}`; }

  function cardHtml(m) {
    const lines = (m.text || '').split('\n'); const first = lines.shift() || '';
    return `<article class="memo-card c-${esc(m.color || 'paper')}${m.pinned ? ' pinned' : ''}" data-memo="${m.id}" tabindex="0" role="button" aria-label="메모 열기: ${esc(m.title || '빈 메모')}">
      ${m.pinned ? `<span class="memo-pin" title="고정됨">${IC.pin}</span>` : ''}
      <div class="memo-text"><b>${esc(first)}</b>${lines.length ? '\n' + esc(lines.join('\n')) : ''}</div>
      <footer><span>${UI.fmtShort(m.updatedAt)}</span><button type="button" class="memo-star" data-star="${m.id}" aria-pressed="${!!m.starred}" aria-label="중요 표시" title="중요">${IC.star}</button></footer>
    </article>`;
  }
  function rowHtml(m) {
    const rest = (m.text || '').split('\n').slice(1).join(' ').trim();
    return `<article class="memo-row-item c-${esc(m.color || 'paper')}" data-memo="${m.id}" tabindex="0" role="button" aria-label="메모 열기: ${esc(m.title || '빈 메모')}">
      <span class="dot"></span>${m.pinned ? `<span class="memo-pin" title="고정됨">${IC.pin}</span>` : ''}
      <span class="grow"><b>${esc(m.title || '빈 메모')}</b><span class="s">${esc(rest.slice(0, 120))}</span></span>
      <span class="d">${UI.fmtShort(m.updatedAt)}</span>
      <button type="button" class="memo-star" data-star="${m.id}" aria-pressed="${!!m.starred}" aria-label="중요 표시" title="중요">${IC.star}</button>
    </article>`;
  }

  // 카드 누르기(팝업 열기)와 별 누르기를 연결해요
  function bindCards(root, refresh) {
    $$('[data-star]', root).forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); const m = Store.post(b.dataset.star); Store.updateMemo(m.id, { starred: !m.starred }); refresh(); };
    });
    $$('[data-memo]', root).forEach((c) => {
      c.onclick = () => open(c.dataset.memo, refresh);
      c.onkeydown = (e) => { if (e.key === 'Enter' && e.target === c) { e.preventDefault(); open(c.dataset.memo, refresh); } };
    });
  }

  // ---- 메모장 화면 ----
  function render(el, openId) {
    const all = Store.memos();
    const q = view.q.trim().toLowerCase();
    let list = view.filter === 'star' ? all.filter((m) => m.starred) : view.filter === 'pin' ? all.filter((m) => m.pinned) : all;
    if (q) list = list.filter((m) => (m.text || '').toLowerCase().includes(q));
    list = sorted(list, view.sort);
    const chip = (k, l, n) => `<button type="button" class="chip" data-filter="${k}" aria-pressed="${view.filter === k}">${l} <em>${n}</em></button>`;
    el.innerHTML = `${UI.mobileBar()}<div class="wrap" style="max-width:1240px">
      <header class="page-head"><div><div class="date"><a href="#/">홈</a> · 메모 ${all.length}개</div><h1>메모장</h1></div></header>
      <div class="memo-bar">
        ${chip('all', '전체', all.length)}${chip('star', '중요', all.filter((m) => m.starred).length)}${chip('pin', '고정', all.filter((m) => m.pinned).length)}
        <span class="spacer"></span>
        <label class="memo-search">${P('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>')}<input type="search" id="memoQ" placeholder="메모 검색" aria-label="메모 검색" value="${esc(view.q)}"></label>
        <select id="memoSort" aria-label="정렬"><option value="updated">수정일 최신순</option><option value="created">만든 날 최신순</option><option value="old">오래된순</option></select>
        <div class="seg" role="group" aria-label="보기 방식"><button type="button" data-layout="grid" aria-pressed="${view.layout === 'grid'}" aria-label="바둑판 보기" title="바둑판 보기">${IC.grid}</button><button type="button" data-layout="list" aria-pressed="${view.layout === 'list'}" aria-label="목록 보기" title="목록 보기">${IC.list}</button></div>
      </div>
      <div class="memo-quick">
        <textarea id="quickText" rows="2" placeholder="간단한 내용은 여기에 메모하세요" aria-label="새 메모"></textarea>
        <div class="row"><span class="hint">Ctrl+Enter로 저장 · 첫 줄이 제목이 돼요</span><button type="button" class="btn small primary" id="quickSave">메모 저장</button></div>
      </div>
      ${list.length ? (view.layout === 'grid' ? `<div class="memo-grid" id="memoList">${list.map(cardHtml).join('')}</div>` : `<div class="memo-list" id="memoList">${list.map(rowHtml).join('')}</div>`)
        : `<div class="panel empty">${q ? '찾는 메모가 없어요.' : view.filter === 'all' ? '아직 메모가 없어요. 위 칸에 적어 보세요.' : '해당하는 메모가 없어요.'}</div>`}
    </div>`;
    const refresh = () => { App.renderNav(); render(el); };
    $('#memoSort').value = view.sort;
    $('#memoSort').onchange = (e) => { view.sort = e.target.value; keepView(); render(el); };
    $$('[data-filter]', el).forEach((b) => { b.onclick = () => { view.filter = b.dataset.filter; keepView(); render(el); }; });
    $$('[data-layout]', el).forEach((b) => { b.onclick = () => { view.layout = b.dataset.layout; keepView(); render(el); }; });
    let st; $('#memoQ').oninput = (e) => { clearTimeout(st); st = setTimeout(() => { view.q = e.target.value; render(el); const i = $('#memoQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    const qt = $('#quickText');
    const grow = () => { qt.style.height = 'auto'; qt.style.height = Math.min(qt.scrollHeight, 320) + 'px'; };
    qt.oninput = grow;
    const saveQuick = () => {
      const t = qt.value.replace(/\s+$/, '');
      if (!t.trim()) { qt.focus(); return; }
      Store.newMemo(t); qt.value = ''; UI.toast('메모를 저장했어요.'); refresh(); $('#quickText').focus();
    };
    $('#quickSave').onclick = saveQuick;
    qt.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveQuick(); } };
    bindCards(el, refresh);
    if (openId && Store.post(openId)) {
      history.replaceState(null, '', '#/memo');
      open(openId, refresh);
    }
  }

  // ---- 메모 크게 보기 (팝업) ----
  function open(id, onChange) {
    let m = id ? Store.post(id) : null;
    if (id && (!m || m.deletedAt)) return;
    const back = document.createElement('div');
    back.className = 'modal-back';
    const colorOf = () => (m && m.color) || 'paper';
    back.innerHTML = `<div class="modal memo-pop c-${colorOf()}" role="dialog" aria-modal="true" aria-label="메모">
      <div class="memo-pop-bar">
        <span class="when" id="mpWhen"></span><span class="spacer"></span>
        <button type="button" class="icon-btn" data-m="star" aria-label="중요" title="중요" aria-pressed="false">${IC.star}</button>
        <button type="button" class="icon-btn" data-m="color" aria-label="메모 색" title="메모 색" aria-expanded="false">${IC.palette}</button>
        <button type="button" class="icon-btn" data-m="pin" aria-label="위에 고정" title="위에 고정" aria-pressed="false">${IC.pin}</button>
        <button type="button" class="icon-btn" data-m="info" aria-label="정보" title="정보" aria-expanded="false">${IC.info}</button>
        <button type="button" class="icon-btn" data-m="trash" aria-label="휴지통으로" title="휴지통으로" style="color:var(--danger)">${IC.trash}</button>
        <button type="button" class="icon-btn" data-m="close" aria-label="닫기" title="닫기 (Esc)">${IC.close}</button>
      </div>
      <div class="memo-colors" id="mpColors" hidden>${Object.entries(COLORS).map(([k, [n, c]]) => `<button type="button" data-color="${k}" style="background:${c}" aria-label="${n}" title="${n}"></button>`).join('')}</div>
      <div class="memo-info" id="mpInfo" hidden></div>
      <textarea id="mpText" placeholder="메모를 적어 보세요. 첫 줄이 제목이 돼요." aria-label="메모 내용"></textarea>
    </div>`;
    const box = $('.memo-pop', back); const ta = $('#mpText', back);
    ta.value = m ? m.text || '' : '';
    let timer = null;
    const paint = () => {
      box.className = `modal memo-pop c-${colorOf()}`;
      $('#mpWhen', back).textContent = m ? `수정 ${fmtFull(m.updatedAt)}` : '새 메모';
      $('[data-m=star]', back).setAttribute('aria-pressed', !!(m && m.starred));
      $('[data-m=pin]', back).setAttribute('aria-pressed', !!(m && m.pinned));
      $$('[data-color]', back).forEach((b) => b.setAttribute('aria-pressed', b.dataset.color === colorOf()));
      const info = $('#mpInfo', back);
      if (!info.hidden) {
        const t = ta.value;
        info.innerHTML = m ? `<dl><dt>만든 날</dt><dd>${fmtFull(m.createdAt)}</dd><dt>고친 날</dt><dd>${fmtFull(m.updatedAt)}</dd><dt>글자 수</dt><dd>${t.length.toLocaleString()}자 (공백 빼고 ${t.replace(/\s/g, '').length.toLocaleString()}자)</dd><dt>줄 수</dt><dd>${t ? t.split('\n').length : 0}줄</dd><dt>상태</dt><dd>${[m.starred ? '중요' : '', m.pinned ? '고정' : '', COLORS[colorOf()][0] + ' 색'].filter(Boolean).join(' · ')}</dd></dl>` : '<p>아직 저장하지 않은 새 메모예요.</p>';
      }
    };
    // 새 메모는 처음 글자를 적을 때 만들어요
    const ensure = () => { if (!m) { m = Store.newMemo(ta.value); App.renderNav(); } return m; };
    const flush = () => { clearTimeout(timer); timer = null; if (m && ta.value !== m.text) Store.updateMemo(m.id, { text: ta.value }); };
    ta.oninput = () => {
      if (!m) { if (!ta.value.trim()) return; ensure(); paint(); return; }
      clearTimeout(timer); timer = setTimeout(() => { flush(); paint(); }, 400);
    };
    const set = (patch) => { ensure(); flush(); Store.updateMemo(m.id, patch); paint(); };
    const close = () => {
      flush();
      if (m && !m.deletedAt && !(m.text || '').trim()) Store.purgePosts([m.id]); // 빈 메모는 남기지 않아요
      back.remove(); document.removeEventListener('keydown', onKey);
      if (onChange) onChange();
    };
    const onKey = (e) => { if (e.key === 'Escape' && back === $('#modalRoot').lastElementChild) close(); };
    back.addEventListener('mousedown', (e) => { if (e.target === back) back._downOnBack = true; else back._downOnBack = false; });
    back.addEventListener('click', async (e) => {
      if (e.target === back && back._downOnBack) return close();
      const c = e.target.closest('[data-color]');
      if (c) { set({ color: c.dataset.color }); return; }
      const b = e.target.closest('[data-m]'); if (!b) return;
      const k = b.dataset.m;
      if (k === 'close') close();
      else if (k === 'star') set({ starred: !(m && m.starred) });
      else if (k === 'pin') { set({ pinned: !(m && m.pinned) }); UI.toast(m.pinned ? '맨 위에 고정했어요.' : '고정을 풀었어요.'); }
      else if (k === 'color' || k === 'info') {
        const pane = $(k === 'color' ? '#mpColors' : '#mpInfo', back); pane.hidden = !pane.hidden; b.setAttribute('aria-expanded', !pane.hidden); paint();
      } else if (k === 'trash') {
        if (!m) { close(); return; }
        flush();
        if (!(m.text || '').trim()) { close(); return; }
        Store.trashPosts([m.id]); UI.toast('메모를 휴지통으로 옮겼어요.'); close();
      }
    });
    document.addEventListener('keydown', onKey);
    $('#modalRoot').appendChild(back);
    paint();
    ta.focus(); if (m) { ta.setSelectionRange(ta.value.length, ta.value.length); ta.scrollTop = 0; }
  }

  // ---- 메인 화면 맨 아래 한 줄 ----
  function homeSection() {
    const all = Store.memos(); const list = sorted(all, 'updated').slice(0, 12);
    return `<section class="card memo-strip" id="memoStrip">
      <div class="card-head"><span class="memo-ic">${IC.memo}</span><h2><a href="#/memo">메모장</a></h2><span class="count">${all.length}개</span><span class="spacer"></span>
        <button type="button" class="round-add" id="memoNew" aria-label="새 메모">${UI.PLUS}</button>
        <a href="#/memo" class="btn small" style="border:0">전체 보기</a></div>
      ${list.length ? `<div class="memo-line">${list.map(cardHtml).join('')}</div>` : '<div class="empty">아직 메모가 없어요. + 를 눌러 짧게 적어 보세요.</div>'}
    </section>`;
  }
  function bindHome(el, refresh) {
    const strip = $('#memoStrip', el); if (!strip) return;
    $('#memoNew', strip).onclick = () => open(null, refresh);
    bindCards(strip, refresh);
  }

  window.Memo = { render, open, homeSection, bindHome, COLORS, IC };
})();
