/* 저장소: 기기 안(IndexedDB)에 모든 데이터를 저장합니다.
   나중에 구글 드라이브 동기화를 붙일 수 있도록 모든 항목에 id와 updatedAt을 둡니다. */
(function () {
  const DB_NAME = 'ict-notes';
  const STORE = 'kv';
  const KEY = 'state';
  let db = null;
  let state = null;
  let saveTimer = null;
  const listeners = new Set();

  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
  function now() { return new Date().toISOString(); }

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('no indexedDB'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  function idbGet() {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const r = tx.objectStore(STORE).get(KEY);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => reject(r.error);
    });
  }
  function idbPut(value) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function seed() {
    const t = now();
    const menus = ['일기', '스크랩', '아이디어노트'].map((name, i) => ({ id: uid('m'), name, order: i, createdAt: t, updatedAt: t }));
    const welcome = {
      id: uid('p'), menuId: menus[0].id, title: '환영합니다',
      html: '<p>이곳은 <b>정보, 창조 그리고 실천</b>의 첫 글이에요.</p><p>위쪽 도구 모음에서 글꼴, 글쓰기 배경(줄, 모눈, 원고지), 줄간격을 바꿔 보세요. 사진과 손그림, 표, 스티커, 특수문자도 넣을 수 있어요.</p><p>설정에서 비밀번호 잠금과 백업을 켜 두면 더 안심하고 쓸 수 있어요.</p>',
      bg: 'line', font: 'Gowun Batang', lineHeight: 34, bgSize: 'm', order: 0, createdAt: t, updatedAt: t, deletedAt: null,
    };
    return { version: 1, menus, posts: [welcome], settings: { pinHash: null, lastBackupAt: null, backupReminder: true } };
  }

  function normalize(s) {
    s.version = s.version || 1;
    s.menus = Array.isArray(s.menus) ? s.menus : [];
    s.posts = Array.isArray(s.posts) ? s.posts : [];
    s.tombs = s.tombs && typeof s.tombs === 'object' ? s.tombs : {};
    s.settings = Object.assign({ pinHash: null, lastBackupAt: null, backupReminder: true }, s.settings || {});
    s.menus.forEach((m, i) => { if (m.order == null) m.order = i; });
    s.posts.forEach((p, i) => {
      if (p.order == null) p.order = i;
      if (p.deletedAt === undefined) p.deletedAt = null;
      p.bg = p.bg || 'line'; p.font = p.font || 'Gowun Batang'; p.lineHeight = p.lineHeight || 34;
      if (p.menuId === 'memo' && p.text == null) { const d = document.createElement('div'); d.innerHTML = (p.html || '').replace(/<\/p>/g, '</p>\n'); p.text = d.textContent.replace(/\n$/, ''); }
      if (!p.bgSize) p.bgSize = p.lineHeight <= 28 ? 's' : p.lineHeight >= 42 ? 'l' : 'm';
    });
    return s;
  }

  async function load() {
    try {
      db = await openDB();
      state = await idbGet();
    } catch (e) {
      db = null;
      try { state = JSON.parse(localStorage.getItem(DB_NAME) || 'null'); } catch (_) { state = null; }
    }
    if (!state) { state = seed(); await persist(); }
    normalize(state);
    return state;
  }

  // 여러 창(본 창·빠른 기록·포스트잇)이 같은 저장소를 씁니다. 한 창이 저장하면 다른 창에 알려 다시 읽게 합니다.
  const WIN_ID = uid('w');
  const chan = ('BroadcastChannel' in window) ? new BroadcastChannel('ict-notes') : null;
  async function persist() {
    const copy = JSON.parse(JSON.stringify(state));
    if (db) await idbPut(copy);
    else localStorage.setItem(DB_NAME, JSON.stringify(copy));
    if (chan) chan.postMessage({ type: 'changed', from: WIN_ID });
  }
  async function reload() {
    let s = null;
    try { s = db ? await idbGet() : JSON.parse(localStorage.getItem(DB_NAME) || 'null'); } catch (_) { s = null; }
    if (!s) return;
    clearTimeout(saveTimer);
    state = normalize(s);
    listeners.forEach((fn) => fn({ external: true }));
  }
  if (chan) chan.onmessage = (e) => { if (e.data && e.data.type === 'changed' && e.data.from !== WIN_ID) reload(); };

  function save(immediate) {
    clearTimeout(saveTimer);
    if (immediate) { listeners.forEach((fn) => fn()); return persist(); }
    saveTimer = setTimeout(() => persist().catch((e) => console.error(e)), 400);
    listeners.forEach((fn) => fn());
    return Promise.resolve();
  }

  // ---- 메뉴 ----
  const menus = () => state.menus.slice().sort((a, b) => a.order - b.order);
  const menu = (id) => state.menus.find((m) => m.id === id);
  function addMenu(name) {
    const t = now();
    const m = { id: uid('m'), name, order: state.menus.length ? Math.max(...state.menus.map((x) => x.order)) + 1 : 0, createdAt: t, updatedAt: t };
    state.menus.push(m); save(); return m;
  }
  function renameMenu(id, name) { const m = menu(id); if (m) { m.name = name; m.updatedAt = now(); save(); } }
  function reorderMenus(ids) { ids.forEach((id, i) => { const m = menu(id); if (m) { m.order = i; m.updatedAt = now(); } }); save(); }
  function deleteMenu(id) {
    const t = now();
    state.posts.forEach((p) => { if (p.menuId === id && !p.deletedAt) { p.deletedAt = t; p.updatedAt = t; p.deletedMenuName = menu(id).name; } });
    state.menus = state.menus.filter((m) => m.id !== id);
    state.tombs[id] = t;
    save();
  }

  // ---- 글 ----
  const post = (id) => state.posts.find((p) => p.id === id);
  function postsOf(menuId, sort) {
    const list = state.posts.filter((p) => p.menuId === menuId && !p.deletedAt);
    if (sort === 'new') return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (sort === 'old') return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return list.sort((a, b) => a.order - b.order);
  }
  const trash = () => state.posts.filter((p) => p.deletedAt).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  function newPost(menuId) {
    const t = now();
    const others = postsOf(menuId);
    others.forEach((p) => { p.order += 1; });
    const p = { id: uid('p'), menuId, title: '', html: '', bg: 'line', font: 'Gowun Batang', lineHeight: 34, bgSize: 'm', order: 0, createdAt: t, updatedAt: t, deletedAt: null };
    state.posts.push(p); save(); return p;
  }
  function updatePost(id, patch) { const p = post(id); if (p) { Object.assign(p, patch, { updatedAt: now() }); save(); } return p; }
  function reorderPosts(ids) { const t = now(); ids.forEach((id, i) => { const p = post(id); if (p && p.order !== i) { p.order = i; p.orderAt = t; } }); save(); }
  function movePosts(ids, menuId) {
    const base = postsOf(menuId).length;
    ids.forEach((id, i) => { const p = post(id); if (p) { p.menuId = menuId; p.order = base + i; p.updatedAt = now(); } });
    save();
  }
  function copyPosts(ids, menuId) {
    const t = now(); const base = postsOf(menuId).length;
    ids.forEach((id, i) => {
      const p = post(id); if (!p) return;
      state.posts.push(Object.assign({}, p, { id: uid('p'), menuId, order: base + i, title: p.title + (p.menuId === menuId ? ' (복사본)' : ''), createdAt: t, updatedAt: t, deletedAt: null }));
    });
    save();
  }
  function trashPosts(ids) { const t = now(); ids.forEach((id) => { const p = post(id); if (p) { p.deletedAt = t; p.updatedAt = t; } }); save(); }
  function restorePosts(ids) {
    ids.forEach((id) => {
      const p = post(id); if (!p) return;
      if (p.menuId !== MEMO && !menu(p.menuId)) {
        let m = menus().find((x) => x.name === p.deletedMenuName);
        if (!m) m = p.deletedMenuName ? addMenu(p.deletedMenuName) : menus()[0] || addMenu('일기');
        p.menuId = m.id;
      }
      p.deletedAt = null; p.order = -1; p.updatedAt = now(); delete p.deletedMenuName;
    });
    save();
  }
  function purgePosts(ids) { const set = new Set(ids); const t = now(); ids.forEach((id) => { state.tombs[id] = t; }); state.posts = state.posts.filter((p) => !set.has(p.id)); save(); }

  // ---- 메모장: 글자만 적는 짧은 메모. 글과 같은 목록에 menuId 'memo'로 저장해서 휴지통·검색·백업을 함께 씁니다 ----
  const MEMO = 'memo';
  const MEMO_COLORS = ['paper', 'green', 'yellow', 'orange', 'pink', 'purple', 'blue', 'gray'];
  function memoHtml(text) {
    const e = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return text.split('\n').map((l) => `<p>${e(l)}</p>`).join('');
  }
  function memoFields(text) { const t = text.replace(/\r/g, ''); return { text: t, title: (t.split('\n').find((l) => l.trim()) || '').trim().slice(0, 60), html: memoHtml(t) }; }
  function memos() { return state.posts.filter((p) => p.menuId === MEMO && !p.deletedAt); }
  function newMemo(text, extra) {
    const t = now();
    const p = Object.assign({ id: uid('n'), menuId: MEMO, color: 'paper', pinned: false, starred: false, bg: 'none', font: 'Noto Sans KR', lineHeight: 34, bgSize: 'm', order: 0, createdAt: t, updatedAt: t, deletedAt: null }, memoFields(text), extra || {});
    state.posts.push(p); save(); return p;
  }
  function updateMemo(id, patch) {
    const p = post(id); if (!p) return null;
    if (patch.text != null) { if (patch.text === p.text) delete patch.text; else Object.assign(patch, memoFields(patch.text)); }
    Object.assign(p, patch, { updatedAt: now() });
    save(); return p;
  }

  function search(q) {
    q = q.trim().toLowerCase(); if (!q) return [];
    const div = document.createElement('div');
    return state.posts.filter((p) => {
      if (p.deletedAt) return false;
      div.innerHTML = p.html;
      return (p.title + ' ' + div.textContent).toLowerCase().includes(q);
    }).slice(0, 50);
  }

  function replaceAll(newState) { state = normalize(newState); return save(true); }
  // 드라이브에서 맞춘 내용을 넣을 때: 변경 알림 없이 저장만 합니다 (동기화가 다시 돌지 않게)
  function applySynced(menus, posts, tombs) { state.menus = menus; state.posts = posts; state.tombs = tombs; normalize(state); clearTimeout(saveTimer); return persist(); }

  window.Store = {
    load, save, reload, uid, now, get state() { return state; }, onChange: (fn) => listeners.add(fn),
    menus, menu, addMenu, renameMenu, reorderMenus, deleteMenu,
    post, postsOf, trash, newPost, updatePost, reorderPosts, movePosts, copyPosts, trashPosts, restorePosts, purgePosts,
    search, replaceAll, applySynced, MEMO, MEMO_COLORS, memos, newMemo, updateMemo,
  };
})();
