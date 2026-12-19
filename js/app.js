/* 앱 시작과 화면 이동 */
(function () {
  const { esc, $, $$ } = UI;
  let route = '';

  const ICONS = { inbox: '📥', '일기': '📔', '아이디어노트': '💡', '스크랩': '📎' };
  const iconOf = (m) => m.icon || ICONS[m.kind] || ICONS[m.name] || '📁';
  const CHEV = (open) => `<svg class="chev${open ? ' open' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
  // 지금 보고 있는 메뉴와 분류 (#/menu/메뉴ID/c/분류ID)
  function current() {
    const p = route.slice(2).split('/');
    if (p[0] === 'menu') return { menuId: p[1], catId: p[2] === 'c' ? p[3] : undefined };
    if (p[0] === 'edit' && Store.post(p[1])) { const x = Store.post(p[1]); return { menuId: x.menuId, catId: x.categoryId || undefined, editing: true }; }
    return {};
  }
  function catTree(m, cur) {
    const posts = Store.postsOf(m.id);
    const count = (cid) => Store.inCategory(posts, cid).length;
    const row = (c, sub) => `<a href="#/menu/${m.id}/c/${c.id}" class="${sub ? 'sub' : ''}${cur.catId === c.id ? ' active' : ''}"><i class="sw" style="background:${esc(c.color || '#6A5CFF')}"></i><span>${esc(c.name)}</span><span class="n">${count(c.id)}</span></a>`;
    const tree = Store.categoryTree(m.id);
    const none = count(null);
    return `<div class="cat-tree">${tree.map((n) => row(n.cat) + n.children.map((k) => row(k, true)).join('')).join('')}`
      + (tree.length && none ? `<a href="#/menu/${m.id}/c/none" class="${cur.catId === 'none' ? 'active' : ''}"><i class="sw" style="background:#B8BBD0"></i><span>분류 없음</span><span class="n">${none}</span></a>` : '')
      + `<button type="button" class="add" data-add-cat="${m.id}">+ 분류 추가</button></div>`;
  }
  function renderNav() {
    const cur = current();
    $('#navMenus').innerHTML = Store.menus().filter((m) => !m.hidden).map((m) => {
      const open = cur.menuId === m.id;
      return `<div data-sort-id="${m.id}"><a href="#/menu/${m.id}" data-nav="menu-${m.id}">${CHEV(open)}<span class="ico" aria-hidden="true">${iconOf(m)}</span><span>${esc(m.name)}</span><em>${Store.postsOf(m.id).length || ''}</em><span class="handle" tabindex="0" role="button" aria-label="${esc(m.name)} 순서 변경 (화살표 키)">${UI.HANDLE}</span></a>${open ? catTree(m, cur) : ''}</div>`;
    }).join('');
    $('#memoCount').textContent = Store.memos().length || '';
    const t = Store.trash().length; $('#trashCount').textContent = t || '';
    $('#lockNow').hidden = !Store.state.settings.pinHash;
    const diary = Store.menus().find((m) => m.locked) || Store.menus().find((m) => m.name === '일기');
    $('#diaryCard').hidden = !diary;
    if (diary) {
      $('#diaryCard').href = '#/menu/' + diary.id;
      const today = new Date().toDateString();
      const wrote = Store.postsOf(diary.id).some((p) => new Date(p.createdAt).toDateString() === today);
      const d = new Date();
      $('#diaryCardSub').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 · ${wrote ? '오늘 썼어요' : '아직 안 썼어요'}`;
    }
    markActive();
  }
  function markActive() {
    const cur = current();
    const key = route.startsWith('#/menu/') && !cur.catId ? 'menu-' + cur.menuId : route.startsWith('#/memo') ? 'memo' : route.startsWith('#/settings/trash') ? 'trash' : route.startsWith('#/settings') ? 'settings' : route === '#/' || route === '' ? 'home' : '';
    $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === key));
  }

  async function addCategoryFlow(menuId) {
    const name = await UI.ask('새 분류', '분류 이름', '', '추가');
    if (!name) return;
    const c = Store.addCategory(menuId, name);
    location.hash = '#/menu/' + menuId + '/c/' + c.id;
  }
  // 「+ 새 글」: 지금 보는 메뉴(없으면 첫 문서형 메뉴)에, 보고 있는 분류로 새 글
  function newPostFlow() {
    const cur = current();
    const m = Store.menu(cur.menuId) || Store.menus().find((x) => x.kind === 'doc' && !x.locked) || Store.menus()[0];
    if (!m) return;
    const p = Store.newPost(m.id);
    if (cur.catId && cur.catId !== 'none' && cur.menuId === m.id) Store.updatePost(p.id, { categoryId: cur.catId });
    location.hash = '#/edit/' + p.id;
  }

  async function addMenuFlow() {
    const name = await UI.ask('새 메뉴', '메뉴 이름', '', '추가');
    if (!name) return;
    const m = Store.addMenu(name); renderNav(); UI.toast(`「${m.name}」 메뉴를 만들었어요.`);
    if (route === '#/' || route === '' || route.startsWith('#/settings')) go();
  }

  function go() {
    const prev = route; route = location.hash || '#/';
    if (prev.startsWith('#/edit/') || prev.startsWith('#/new/')) Editor.leave();
    $('#app').classList.remove('side-open');
    const view = $('#view'); const parts = route.slice(2).split('/');
    window.scrollTo(0, 0);
    if (parts[0] === 'menu') Home.renderMenu(view, parts[1], parts[2] === 'c' ? parts[3] : undefined);
    else if (parts[0] === 'new') {
      if (!Store.menu(parts[1])) { location.hash = '#/'; return; }
      const p = Store.newPost(parts[1]); if (parts[2] && Store.category(parts[2])) Store.updatePost(p.id, { categoryId: parts[2] }); history.replaceState(null, '', '#/edit/' + p.id); route = '#/edit/' + p.id; Editor.render(view, p.id, true);
    } else if (parts[0] === 'edit') Editor.render(view, parts[1]);
    else if (parts[0] === 'memo') Memo.render(view, parts[1]);
    else if (parts[0] === 'settings') Settings.render(view, parts[1]);
    else if (parts[0] === 'search') Home.renderSearch(view, decodeURIComponent(parts.slice(1).join('/')));
    else Home.renderHome(view);
    renderNav();
  }

  async function start() {
    await Store.load();
    await Lock.unlock();
    $('#app').hidden = false;
    Sortable($('#navMenus'), (ids) => { Store.reorderMenus(ids); renderNav(); if (route === '#/' || route === '') go(); });
    $('#navAdd').onclick = addMenuFlow;
    $('#newPost').onclick = newPostFlow;
    $('#navMenus').addEventListener('click', (e) => { const b = e.target.closest('[data-add-cat]'); if (b) { e.preventDefault(); addCategoryFlow(b.dataset.addCat); } });
    $('#lockNow').onclick = () => { if (route.startsWith('#/edit/')) Editor.saveNow(); Lock.lockNow(); };
    document.addEventListener('click', (e) => { if (e.target.closest('[data-open-side]')) $('#app').classList.add('side-open'); });
    $('#scrim').onclick = () => $('#app').classList.remove('side-open');
    $('#sideClose').onclick = () => $('#app').classList.remove('side-open');
    let st; $('#search').addEventListener('input', (e) => { clearTimeout(st); const q = e.target.value.trim(); st = setTimeout(() => { location.hash = q ? '#/search/' + encodeURIComponent(q) : '#/'; }, 300); });
    window.addEventListener('hashchange', go);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (route.startsWith('#/edit/')) Editor.saveNow(); Store.save(true); } });
    window.addEventListener('pagehide', () => { if (route.startsWith('#/edit/')) Editor.saveNow(); Store.save(true); });
    Sync.start();
    const paintSync = () => { const b = $('#syncBtn'); b.hidden = !Sync.cfg.connected; $('#syncLabel').textContent = Sync.label(); b.dataset.state = Sync.status; b.title = Sync.error || (Sync.cfg.lastSyncAt ? '마지막 동기화 ' + UI.fmtTime(Sync.cfg.lastSyncAt) : ''); if (route.startsWith('#/settings')) { const el = $('#syncState'); if (el) el.textContent = Sync.label() + (Sync.error ? ' · ' + Sync.error : ''); } };
    Sync.onStatus(paintSync); paintSync();
    $('#syncBtn').onclick = () => Sync.syncNow(true);
    go();
    // 상주 프로그램: 바깥 링크는 브라우저로, 빠른 기록·포스트잇에서 「열기」를 누르면 그 화면으로
    Desk.catchLinks();
    Desk.listen('go', (hash) => { if (hash && hash !== location.hash) location.hash = hash; });
    // 다른 창(빠른 기록·포스트잇)에서 바꾸면 지금 화면을 다시 그립니다. 글을 쓰는 중이나 대화상자가 열려 있으면 그대로 둡니다.
    Store.onChange((info) => {
      if (!info || !info.external) return;
      renderNav();
      if (route.startsWith('#/edit/') || route.startsWith('#/new/') || document.querySelector('.modal-back')) return;
      const y = window.scrollY; go(); window.scrollTo(0, y);
    });
    if (Desk.isApp) document.documentElement.classList.add('in-app');
    if (!Desk.isApp && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  window.App = { renderNav, addMenuFlow, go };
  start().catch((e) => { console.error(e); document.body.innerHTML = '<p style="padding:24px">앱을 시작하지 못했어요: ' + esc(e.message) + '</p>'; });
})();
