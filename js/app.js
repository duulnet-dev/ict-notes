/* 앱 시작과 화면 이동 */
(function () {
  const { esc, $, $$ } = UI;
  let route = '';

  function renderNav() {
    $('#navMenus').innerHTML = Store.menus().map((m) => `<div data-sort-id="${m.id}" style="display:flex;align-items:center"><span class="handle" tabindex="0" role="button" aria-label="${esc(m.name)} 순서 변경 (화살표 키)">${UI.HANDLE}</span><a href="#/menu/${m.id}" data-nav="menu-${m.id}" style="flex:1"><span>${esc(m.name)}</span><em>${Store.postsOf(m.id).length}</em></a></div>`).join('');
    $('#memoCount').textContent = Store.memos().length || '';
    const t = Store.trash().length; $('#trashCount').textContent = t || '';
    $('#lockNow').hidden = !Store.state.settings.pinHash;
    markActive();
  }
  function markActive() {
    const key = route.startsWith('#/menu/') ? 'menu-' + route.split('/')[2] : route.startsWith('#/memo') ? 'memo' : route.startsWith('#/settings/trash') ? 'trash' : route.startsWith('#/settings') ? 'settings' : route === '#/' || route === '' ? 'home' : '';
    $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === key));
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
    if (parts[0] === 'menu') Home.renderMenu(view, parts[1]);
    else if (parts[0] === 'new') {
      if (!Store.menu(parts[1])) { location.hash = '#/'; return; }
      const p = Store.newPost(parts[1]); history.replaceState(null, '', '#/edit/' + p.id); route = '#/edit/' + p.id; Editor.render(view, p.id, true);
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
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  window.App = { renderNav, addMenuFlow, go };
  start().catch((e) => { console.error(e); document.body.innerHTML = '<p style="padding:24px">앱을 시작하지 못했어요: ' + esc(e.message) + '</p>'; });
})();
