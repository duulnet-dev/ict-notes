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
  function idbPut(value, key) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key || KEY);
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

  const INBOX = 'inbox';
  const QUOTES = 'quotes';
  // 오늘의 명언 기본 분류(종류 > 분야). 고정 id라 여러 기기에서 겹치지 않아요. 사용자가 고치고 지울 수 있어요.
  const QUOTE_CATS = [
    ['명언', '#6A5CFF', ['삶', '용기', '배움', '일과 실천', '창작', '시간', '관계', '마음']],
    ['감성문구', '#E0679B', ['아침', '밤', '봄', '여름', '가을', '겨울', '위로', '설렘', '그리움', '감사']],
    ['비법', '#2E9D8F', ['정리·기록', '공부', '집중', '건강', '돈', '글쓰기', '디자인']],
  ];
  function seedQuoteCategories(s) {
    if (s.settings.quoteCatsSeeded) return;
    const t = '2026-12-19T00:00:00.000Z';
    QUOTE_CATS.forEach(([name, color, subs], i) => {
      const pid = 'qc-' + i;
      if (!s.categories.some((c) => c.id === pid) && !s.tombs[pid]) s.categories.push({ id: pid, menuId: QUOTES, parentId: null, name, color, order: i, createdAt: t, updatedAt: t });
      subs.forEach((sub, j) => { const id = pid + '-' + j; if (!s.categories.some((c) => c.id === id) && !s.tombs[id]) s.categories.push({ id, menuId: QUOTES, parentId: pid, name: sub, color, order: j, createdAt: t, updatedAt: t }); });
    });
    s.settings.quoteCatsSeeded = true;
  }

  function normalize(s) {
    s.version = s.version || 1;
    s.menus = Array.isArray(s.menus) ? s.menus : [];
    s.posts = Array.isArray(s.posts) ? s.posts : [];
    s.tombs = s.tombs && typeof s.tombs === 'object' ? s.tombs : {};
    s.settings = Object.assign({ pinHash: null, lastBackupAt: null, backupReminder: true, diaryPinHash: null, stickySkin: 'paper', fontScale: 1 }, s.settings || {});
    s.categories = Array.isArray(s.categories) ? s.categories : [];
    s.quotes = Array.isArray(s.quotes) ? s.quotes : [];
    s.menus.forEach((m, i) => {
      if (m.order == null) m.order = i;
      // 2.0 메뉴 정보: 종류(doc 문서형 / scrap 스크랩형 / memo 메모형 / inbox 수집함), 숨김, 따로 잠금(일기)
      if (!m.kind) m.kind = m.id === INBOX ? 'inbox' : /스크랩/.test(m.name) ? 'scrap' : 'doc';
      if (m.hidden == null) m.hidden = false;
      if (m.locked == null) m.locked = m.name === '일기';
    });
    // 수집함: 모든 기기에서 같은 id를 써서 동기화할 때 두 개로 갈라지지 않게 합니다
    if (!s.menus.some((m) => m.id === INBOX) && !(s.tombs && s.tombs[INBOX])) {
      s.menus.forEach((m) => { m.order += 1; });
      const t = now(); s.menus.push({ id: INBOX, name: '수집함', kind: 'inbox', system: true, hidden: false, locked: false, order: 0, createdAt: t, updatedAt: t });
    }
    seedQuoteCategories(s);
    s.categories.forEach((c, i) => { if (c.order == null) c.order = i; if (c.parentId === undefined) c.parentId = null; });
    s.posts.forEach((p, i) => {
      if (p.order == null) p.order = i;
      if (p.deletedAt === undefined) p.deletedAt = null;
      p.bg = p.bg || 'line'; p.font = p.font || 'Gowun Batang'; p.lineHeight = p.lineHeight || 34;
      if (p.menuId === 'memo' && p.text == null) { const d = document.createElement('div'); d.innerHTML = (p.html || '').replace(/<\/p>/g, '</p>\n'); p.text = d.textContent.replace(/\n$/, ''); }
      if (!p.bgSize) p.bgSize = p.lineHeight <= 28 ? 's' : p.lineHeight >= 42 ? 'l' : 'm';
      if (p.categoryId === undefined) p.categoryId = null;
      if (p.starred == null) p.starred = false;
      if (!Array.isArray(p.tags)) p.tags = [];
    });
    s.version = 2;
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
    // 2.0 구조로 처음 바꿀 때 바꾸기 전 내용을 그대로 한 벌 남겨 둡니다
    if ((state.version || 1) < 2) {
      const before = JSON.parse(JSON.stringify(state));
      try { if (db) await idbPut(before, 'backup-v1'); else localStorage.setItem(DB_NAME + '-backup-v1', JSON.stringify(before)); } catch (e) { console.warn('v1 백업 실패', e); }
      normalize(state); await persist();
    }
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

  // ---- 분류: 메뉴마다(메모장 'memo', 수집함 'inbox', 오늘의 명언 'quotes' 포함) 한 단계 하위 분류까지 ----
  const category = (id) => state.categories.find((c) => c.id === id);
  function categoriesOf(menuId, parentId) {
    return state.categories.filter((c) => c.menuId === menuId && (parentId === undefined || c.parentId === (parentId || null))).sort((a, b) => a.order - b.order);
  }
  function categoryTree(menuId) { return categoriesOf(menuId, null).map((c) => ({ cat: c, children: categoriesOf(menuId, c.id) })); }
  function addCategory(menuId, name, parentId, color) {
    const t = now(); const sib = categoriesOf(menuId, parentId || null);
    const c = { id: uid('c'), menuId, parentId: parentId || null, name, color: color || '#6A5CFF', order: sib.length ? Math.max(...sib.map((x) => x.order)) + 1 : 0, createdAt: t, updatedAt: t };
    state.categories.push(c); save(); return c;
  }
  function updateCategory(id, patch) { const c = category(id); if (c) { Object.assign(c, patch, { updatedAt: now() }); save(); } return c; }
  // 같은 층 안에서 순서 바꾸기(끌기·화살표·번호 모두 이걸로)
  function reorderCategories(ids) { const t = now(); ids.forEach((id, i) => { const c = category(id); if (c && c.order !== i) { c.order = i; c.updatedAt = t; } }); save(); }
  // 다른 분류 아래로 옮기기(parentId null = 맨 위 층). 하위 분류가 있는 분류는 다른 분류 아래로 못 들어가요(한 단계만)
  function moveCategory(id, parentId) {
    const c = category(id); if (!c) return false;
    parentId = parentId || null;
    if (parentId) { const p = category(parentId); if (!p || p.parentId || p.id === id || p.menuId !== c.menuId || categoriesOf(c.menuId, id).length) return false; }
    const sib = categoriesOf(c.menuId, parentId).filter((x) => x.id !== id);
    c.parentId = parentId; c.order = sib.length ? Math.max(...sib.map((x) => x.order)) + 1 : 0; c.updatedAt = now(); save(); return true;
  }
  // 지우면 하위 분류도 함께 지우고, 그 안의 글은 「분류 없음」으로
  function deleteCategory(id) {
    const c = category(id); if (!c) return;
    const t = now(); const ids = new Set([id, ...categoriesOf(c.menuId, id).map((x) => x.id)]);
    state.posts.forEach((p) => { if (ids.has(p.categoryId)) { p.categoryId = null; p.updatedAt = t; } });
    state.quotes.forEach((q) => { if (ids.has(q.categoryId)) { q.categoryId = null; q.updatedAt = t; } });
    state.categories = state.categories.filter((x) => !ids.has(x.id));
    ids.forEach((x) => { state.tombs[x] = t; });
    save();
  }
  function setCategory(ids, categoryId) { const t = now(); ids.forEach((id) => { const p = post(id) || state.quotes.find((q) => q.id === id); if (p) { p.categoryId = categoryId || null; p.updatedAt = t; } }); save(); }
  // 분류 하나에 든 글(하위 분류 글 포함). categoryId null = 분류 없음
  function inCategory(list, categoryId) {
    if (categoryId === undefined) return list;
    if (categoryId === null) return list.filter((p) => !p.categoryId);
    const ids = new Set([categoryId, ...state.categories.filter((c) => c.parentId === categoryId).map((c) => c.id)]);
    return list.filter((p) => ids.has(p.categoryId));
  }

  // ---- 오늘의 명언 ----
  const quotes = () => state.quotes.filter((q) => !q.deletedAt);
  function addQuote(fields) {
    const t = now();
    const q = Object.assign({ id: uid('q'), kind: '명언', categoryId: null, text: '', author: '', work: '', source: 'mine', lang: 'ko', tags: [], liked: false, wallpaper: null, shownOn: null, order: state.quotes.length, createdAt: t, updatedAt: t, deletedAt: null }, fields);
    state.quotes.push(q); save(); return q;
  }
  function updateQuote(id, patch) { const q = state.quotes.find((x) => x.id === id); if (q) { Object.assign(q, patch, { updatedAt: now() }); save(); } return q; }

  function search(q) {
    q = q.trim().toLowerCase(); if (!q) return [];
    const div = document.createElement('div');
    return state.posts.filter((p) => {
      if (p.deletedAt) return false;
      div.innerHTML = p.html;
      return (p.title + ' ' + div.textContent).toLowerCase().includes(q);
    }).slice(0, 50);
  }

  function replaceAll(newState) {
    // 예전 백업(분류 없음)을 되살리면 명언 기본 분류를 다시 넣어요
    if (newState.settings && !(newState.categories || []).some((c) => c.menuId === QUOTES)) newState.settings.quoteCatsSeeded = false;
    state = normalize(newState); return save(true);
  }
  // 드라이브에서 맞춘 내용을 넣을 때: 변경 알림 없이 저장만 합니다 (동기화가 다시 돌지 않게)
  function applySynced(menus, posts, tombs, extra) { state.menus = menus; state.posts = posts; state.tombs = tombs; if (extra) { if (extra.categories) state.categories = extra.categories; if (extra.quotes) state.quotes = extra.quotes; } normalize(state); clearTimeout(saveTimer); return persist(); }

  window.Store = {
    load, save, reload, uid, now, get state() { return state; }, onChange: (fn) => listeners.add(fn),
    menus, menu, addMenu, renameMenu, reorderMenus, deleteMenu,
    post, postsOf, trash, newPost, updatePost, reorderPosts, movePosts, copyPosts, trashPosts, restorePosts, purgePosts,
    search, replaceAll, applySynced, MEMO, MEMO_COLORS, memos, newMemo, updateMemo,
    INBOX, QUOTES, category, categoriesOf, categoryTree, addCategory, updateCategory, reorderCategories, moveCategory, deleteCategory, setCategory, inCategory,
    quotes, addQuote, updateQuote,
  };
})();
