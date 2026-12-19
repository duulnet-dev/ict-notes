/* 메인(메뉴 2단)과 메뉴별 글 목록 */
(function () {
  const { esc, $, $$ } = UI;

  function backupBanner() {
    const s = Store.state.settings;
    if (!s.backupReminder) return '';
    const posts = Store.state.posts.filter((p) => !p.deletedAt).length;
    if (!posts) return '';
    const last = s.lastBackupAt ? new Date(s.lastBackupAt) : null;
    const days = last ? (Date.now() - last) / 86400000 : Infinity;
    if (days < 7) return '';
    return `<div class="banner"><span>${last ? `마지막 백업이 ${Math.floor(days)}일 전이에요.` : '아직 백업한 적이 없어요.'} 소중한 기록을 지키려면 백업 파일을 만들어 두세요.</span><a class="btn small primary" href="#/settings/backup">백업하기</a></div>`;
  }

  function renderHome(view) {
    const menus = Store.menus();
    view.innerHTML = `${UI.mobileBar()}<div class="wrap">
      <header class="page-head"><div><div class="date">${UI.fmtLong(new Date().toISOString())}</div><h1>오늘의 기록</h1></div>
        ${menus.length ? `<a class="btn primary" href="#/new/${menus[0].id}">${UI.PEN}새 글 쓰기</a>` : ''}</header>
      ${backupBanner()}
      <div class="menu-grid" id="menuGrid">
        ${menus.map((m) => {
          const list = Store.postsOf(m.id);
          return `<section class="card" data-sort-id="${m.id}">
            <div class="card-head"><span class="handle" tabindex="0" role="button" aria-label="${esc(m.name)} 순서 변경 (화살표 키)">${UI.HANDLE}</span>
              <h2><a href="#/menu/${m.id}">${esc(m.name)}</a></h2><span class="count">${list.length}개</span><span class="spacer"></span>
              <a class="round-add" href="#/new/${m.id}" aria-label="${esc(m.name)}에 새 글">${UI.PLUS}</a>
              <a href="#/menu/${m.id}" class="btn small" style="border:0">전체 보기</a></div>
            ${list.length ? `<ul class="post-mini">${list.slice(0, 5).map((p) => `<li><a href="#/edit/${p.id}"><span class="grow"><span class="t">${esc(p.title || '제목 없음')}</span><span class="s">${esc(UI.excerpt(p.html, 60)) || '&nbsp;'}</span></span><span class="d">${UI.fmtShort(p.createdAt)}</span></a></li>`).join('')}</ul>`
              : `<div class="empty">아직 글이 없어요. <a href="#/new/${m.id}">첫 글 쓰기</a></div>`}
          </section>`;
        }).join('')}
        <button type="button" class="add-card" id="addMenuCard"><span class="round-add">${UI.PLUS}</span>메뉴 추가<small>예: 독서 기록, 여행 노트</small></button>
      </div>
      ${Memo.homeSection()}</div>`;
    Sortable($('#menuGrid'), (ids) => { Store.reorderMenus(ids); App.renderNav(); });
    $('#addMenuCard').onclick = App.addMenuFlow;
    Memo.bindHome(view, () => { App.renderNav(); renderHome(view); });
  }

  // 메뉴별 글 목록 — 여러 개 선택, 이동, 복사, 휴지통, 순서 변경
  const sel = new Set();
  let sortMode = 'manual';
  let currentMenu = null;

  function renderMenu(view, menuId, catId) {
    const m = Store.menu(menuId);
    if (!m) { location.hash = '#/'; return; }
    if (currentMenu !== menuId) { sel.clear(); currentMenu = menuId; }
    const cat = catId && catId !== 'none' ? Store.category(catId) : null;
    if (catId && catId !== 'none' && !cat) { location.hash = '#/menu/' + menuId; return; }
    const list = Store.inCategory(Store.postsOf(menuId, sortMode === 'manual' ? null : sortMode), catId === 'none' ? null : catId);
    for (const id of Array.from(sel)) if (!list.find((p) => p.id === id)) sel.delete(id);
    const all = list.length && sel.size === list.length;
    view.innerHTML = `${UI.mobileBar()}<div class="wrap" style="max-width:980px">
      <header class="page-head"><div><div class="date"><a href="#/">홈</a> · ${catId ? `<a href="#/menu/${m.id}">${esc(m.name)}</a> · ` : ''}글 ${list.length}개</div><h1>${catId ? esc(cat ? cat.name : '분류 없음') : esc(m.name)}</h1></div>
        <a class="btn primary" href="#/new/${m.id}${cat ? '/' + cat.id : ''}">${UI.PEN}새 글 쓰기</a></header>
      <div class="selbar">
        <label><input type="checkbox" class="chk" id="selAll" ${all ? 'checked' : ''} aria-label="전체 선택">${sel.size ? `${sel.size}개 선택됨` : '전체 선택'}</label>
        <span class="sep"></span>
        <button type="button" class="tool" data-act="move" ${sel.size ? '' : 'disabled'}>이동</button>
        <button type="button" class="tool" data-act="copy" ${sel.size ? '' : 'disabled'}>복사</button>
        <button type="button" class="tool" data-act="export" ${sel.size ? '' : 'disabled'}>내보내기</button>
        <button type="button" class="tool" data-act="trash" style="color:var(--danger)" ${sel.size ? '' : 'disabled'}>휴지통으로</button>
        <span class="spacer"></span>
        <label style="color:var(--muted);font-size:13px">정렬 <select id="sortSel"><option value="manual">직접 정렬</option><option value="new">최신순</option><option value="old">오래된순</option></select></label>
      </div>
      ${list.length ? `<div class="post-list" id="postList">${list.map((p) => {
        const img = UI.firstImage(p.html);
        return `<article class="post ${sel.has(p.id) ? 'sel' : ''}" data-sort-id="${p.id}">
          <div class="side-col"><input type="checkbox" class="chk" data-sel="${p.id}" ${sel.has(p.id) ? 'checked' : ''} aria-label="${esc(p.title || '제목 없음')} 선택">
            ${sortMode === 'manual' ? `<span class="handle" tabindex="0" role="button" aria-label="순서 변경 (화살표 키)">${UI.HANDLE}</span>` : ''}</div>
          <div class="body"><h3><a href="#/edit/${p.id}">${esc(p.title || '제목 없음')}</a></h3><div class="meta">${UI.fmtLong(p.createdAt)}</div><p>${esc(UI.excerpt(p.html, 160))}</p></div>
          ${img ? `<div class="thumb" style="background-image:url('${img}')"></div>` : ''}
        </article>`;
      }).join('')}</div>` : `<div class="panel empty">이 메뉴에는 아직 글이 없어요. <a href="#/new/${m.id}">첫 글 쓰기</a></div>`}
    </div>`;
    $('#sortSel').value = sortMode;
    $('#sortSel').onchange = (e) => { sortMode = e.target.value; renderMenu(view, menuId); };
    $('#selAll').onchange = (e) => { sel.clear(); if (e.target.checked) list.forEach((p) => sel.add(p.id)); renderMenu(view, menuId); };
    $$('[data-sel]', view).forEach((c) => { c.onchange = () => { c.checked ? sel.add(c.dataset.sel) : sel.delete(c.dataset.sel); renderMenu(view, menuId); }; });
    if (sortMode === 'manual') Sortable($('#postList'), (ids) => Store.reorderPosts(ids));
    $$('[data-act]', view).forEach((b) => {
      b.onclick = async () => {
        const ids = list.filter((p) => sel.has(p.id)).map((p) => p.id);
        if (!ids.length) return;
        const act = b.dataset.act;
        if (act === 'move') {
          const to = await UI.chooseMenu(`${ids.length}개 글을 어디로 옮길까요?`, menuId);
          if (to) { Store.movePosts(ids, to); sel.clear(); UI.toast(`${Store.menu(to).name}(으)로 옮겼어요.`); }
        } else if (act === 'copy') {
          const to = await UI.chooseMenu(`${ids.length}개 글을 어디에 복사할까요?`);
          if (to) { Store.copyPosts(ids, to); UI.toast(`${Store.menu(to).name}에 복사했어요.`); }
        } else if (act === 'trash') {
          Store.trashPosts(ids); sel.clear(); UI.toast(`${ids.length}개 글을 휴지통으로 옮겼어요.`);
        } else if (act === 'export') {
          Backup.exportFlow(ids);
          return;
        }
        App.renderNav(); renderMenu(view, menuId);
      };
    });
  }

  function renderSearch(view, q) {
    const res = Store.search(q);
    view.innerHTML = `${UI.mobileBar()}<div class="wrap" style="max-width:980px">
      <header class="page-head"><div><div class="date"><a href="#/">홈</a></div><h1>“${esc(q)}” 검색</h1></div></header>
      ${res.length ? `<div class="post-list">${res.map((p) => `<article class="post"><div class="body"><h3><a href="#/${p.menuId === Store.MEMO ? 'memo' : 'edit'}/${p.id}">${esc(p.title || '제목 없음')}</a></h3><div class="meta">${p.menuId === Store.MEMO ? '메모장' : esc((Store.menu(p.menuId) || {}).name || '')} · ${UI.fmtLong(p.createdAt)}</div><p>${esc(UI.excerpt(p.html, 160))}</p></div></article>`).join('')}</div>`
        : '<div class="panel empty">찾는 글이 없어요.</div>'}</div>`;
  }

  window.Home = { renderHome, renderMenu, renderSearch };
})();
