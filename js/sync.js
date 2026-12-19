/* 구글 드라이브 동기화
   - 글은 언제나 이 기기에 먼저 저장되고, 연결되어 있으면 드라이브의 「정보창조실천」 폴더에 있는 data.json과 맞춥니다.
   - 권한은 drive.file: 이 앱이 만든 파일만 보고 고칠 수 있어요. 드라이브의 다른 파일은 건드리지 않아요.
   - 두 기기에서 같은 글을 고쳤다면 나중에 저장한 쪽이 남고, 다른 쪽은 휴지통에 「다른 기기 판」으로 보관해요.
   - 구글 로그인은 https 주소에서만 됩니다. 로그인 한 번은 약 1시간 유지되고, 그 뒤엔 「드라이브 연결」 버튼을 한 번 눌러 주세요. */
(function () {
  const CFG_KEY = 'ict-sync';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FOLDER = '정보창조실천';
  const FILE = 'data.json';
  const API = 'https://www.googleapis.com/drive/v3';
  const UP = 'https://www.googleapis.com/upload/drive/v3';

  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (_) { cfg = {}; }
  cfg = Object.assign({ clientId: '', connected: false, fileId: null, base: {}, lastSyncAt: null }, cfg);
  const saveCfg = () => localStorage.setItem(CFG_KEY, JSON.stringify(cfg));

  let token = null, tokenExp = 0, tokenClient = null, gisPromise = null;
  let busy = false, again = false, timer = null;
  let status = 'off', lastError = '';
  const watchers = new Set();

  const isHttps = () => location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const hasToken = () => token && Date.now() < tokenExp - 60000;
  function setStatus(s, err) { status = s; lastError = err || ''; watchers.forEach((fn) => fn()); }
  function label() {
    if (!cfg.connected) return '드라이브 연결 안 함';
    return ({ off: '드라이브 연결 안 함', login: '드라이브 연결 (눌러서)', syncing: '동기화 중…', ok: '동기화됨', offline: '인터넷 없음 · 기기에 저장됨', error: '동기화 오류 (눌러서 다시)', wait: '동기화 대기 중' })[status] || '';
  }

  // ---- 구글 로그인 ----
  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => resolve(); s.onerror = () => { gisPromise = null; reject(new Error('구글 로그인 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.')); };
      document.head.appendChild(s);
    });
    return gisPromise;
  }
  async function login(firstTime) {
    if (!isHttps()) throw new Error('구글 로그인은 https 주소에서만 돼요. 인터넷 주소로 연 앱에서 연결해 주세요.');
    if (!cfg.clientId) throw new Error('먼저 설정 > 구글 드라이브에서 클라이언트 ID를 넣어 주세요.');
    await loadGis();
    return new Promise((resolve, reject) => {
      tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: cfg.clientId, scope: SCOPE,
        callback: (r) => {
          if (r.error) return reject(new Error('구글 연결이 취소되었거나 실패했어요. (' + r.error + ')'));
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return reject(new Error('드라이브 권한에 체크해 주셔야 동기화할 수 있어요.'));
          token = r.access_token; tokenExp = Date.now() + (r.expires_in || 3600) * 1000; resolve();
        },
        error_callback: (e) => reject(new Error(e && e.type === 'popup_closed' ? '로그인 창이 닫혔어요.' : '로그인 창을 열지 못했어요. 팝업 차단을 풀어 주세요.')),
      });
      tokenClient.requestAccessToken({ prompt: firstTime ? 'consent' : '' });
    });
  }

  // ---- 드라이브 파일 ----
  async function api(url, opts) {
    const res = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + token }, (opts || {}).headers) }));
    if (res.status === 401) { token = null; const e = new Error('login'); e.login = true; throw e; }
    if (!res.ok) throw new Error('드라이브 응답 오류 ' + res.status);
    return res;
  }
  async function findOne(q) {
    const r = await (await api(API + '/files?spaces=drive&fields=files(id,version)&q=' + encodeURIComponent(q + ' and trashed=false'))).json();
    return r.files && r.files[0] ? r.files[0] : null;
  }
  async function ensureFile() {
    if (cfg.fileId) {
      try { const m = await (await api(API + '/files/' + cfg.fileId + '?fields=id,version,trashed')).json(); if (!m.trashed) return cfg.fileId; } catch (e) { if (e.login) throw e; }
      cfg.fileId = null;
    }
    let folder = await findOne(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder'`);
    if (!folder) folder = await (await api(API + '/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }) })).json();
    let file = await findOne(`name='${FILE}' and '${folder.id}' in parents`);
    if (!file) {
      const meta = { name: FILE, parents: [folder.id], mimeType: 'application/json', description: '정보, 창조 그리고 실천 앱의 동기화 파일이에요. 지우거나 고치지 마세요.' };
      const b = 'ict' + Math.random().toString(36).slice(2);
      const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n{}\r\n--${b}--`;
      file = await (await api(UP + '/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body })).json();
    }
    cfg.fileId = file.id; saveCfg(); return file.id;
  }
  const version = async (id) => (await (await api(API + '/files/' + id + '?fields=version')).json()).version;

  // ---- 합치기 ----
  const stamp = (x) => (x.orderAt && x.orderAt > x.updatedAt ? x.orderAt : x.updatedAt) || '';
  const sig = (list) => list.map((x) => x.id + '@' + stamp(x) + (x.deletedAt ? 'd' : '')).sort().join('|');

  function merge(local, remote) {
    const firstTime = !Object.keys(cfg.base).length;
    const tombs = Object.assign({}, remote.tombs || {});
    Object.entries(local.tombs || {}).forEach(([id, t]) => { if (!tombs[id] || tombs[id] < t) tombs[id] = t; });
    let lMenus = local.menus.map((m) => Object.assign({}, m));
    let lPosts = local.posts.map((p) => Object.assign({}, p));
    const rMenus = remote.menus || [], rPosts = remote.posts || [];

    // 처음 연결하는 기기: 이름이 같은 메뉴는 하나로, 내용이 똑같은 글(예: 환영 글)은 한 번만 남겨요
    if (firstTime && (rMenus.length || rPosts.length)) {
      const remap = {};
      lMenus = lMenus.filter((m) => { const twin = rMenus.find((r) => r.name === m.name && r.id !== m.id); if (twin) { remap[m.id] = twin.id; return false; } return true; });
      lPosts.forEach((p) => { if (remap[p.menuId]) p.menuId = remap[p.menuId]; });
      lPosts = lPosts.filter((p) => !rPosts.some((r) => r.id !== p.id && r.title === p.title && r.html === p.html && r.menuId === p.menuId));
    }

    const conflicts = [];
    function mergeList(lList, rList, isPost) {
      const byId = new Map();
      lList.forEach((x) => byId.set(x.id, { l: x }));
      rList.forEach((x) => { const e = byId.get(x.id) || {}; e.r = x; byId.set(x.id, e); });
      const out = [];
      byId.forEach(({ l, r }, id) => {
        if (tombs[id]) return;
        if (!l || !r) { out.push(l || r); return; }
        if (stamp(l) === stamp(r) && l.updatedAt === r.updatedAt) { out.push(l); return; }
        const win = stamp(l) >= stamp(r) ? l : r, lose = win === l ? r : l;
        const base = cfg.base[id];
        if (isPost && base && l.updatedAt !== r.updatedAt && l.updatedAt !== base && r.updatedAt !== base && (l.html !== r.html || l.title !== r.title || l.text !== r.text)) {
          const t = new Date().toISOString();
          conflicts.push(Object.assign({}, lose, { id: Store.uid(lose.menuId === Store.MEMO ? 'n' : 'p'), title: (lose.title || '제목 없음') + ' (다른 기기 판)', deletedAt: t, updatedAt: t, conflictOf: id }));
        }
        out.push(win);
      });
      return out;
    }
    const menus = mergeList(lMenus, rMenus, false);
    const posts = mergeList(lPosts, rPosts, true).concat(conflicts);
    const categories = mergeList((local.categories || []).map((x) => Object.assign({}, x)), remote.categories || [], false);
    const quotes = mergeList((local.quotes || []).map((x) => Object.assign({}, x)), remote.quotes || [], false);
    // 오래된 삭제 기록(90일)은 정리
    const old = new Date(Date.now() - 90 * 864e5).toISOString();
    Object.keys(tombs).forEach((id) => { if (tombs[id] < old) delete tombs[id]; });
    return { menus, posts, categories, quotes, tombs, conflicts: conflicts.length };
  }

  // ---- 동기화 한 번 ----
  const blocked = () => /^#\/(edit|new)\//.test(location.hash) || document.querySelector('#modalRoot > *');
  async function syncNow(interactive) {
    if (!cfg.connected) return;
    if (busy) { again = true; return; }
    if (!navigator.onLine) { setStatus('offline'); return; }
    if (!hasToken()) {
      if (!interactive) { setStatus('login'); return; }
      try { await login(false); } catch (e) { setStatus('login', e.message); if (interactive) UI.toast(e.message); return; }
    }
    if (!interactive && blocked()) { setStatus('wait'); schedule(5000); return; }
    busy = true; setStatus('syncing');
    try {
      if (window.Editor && /^#\/edit\//.test(location.hash)) Editor.saveNow();
      const id = await ensureFile();
      let result;
      for (let tries = 0; tries < 3; tries++) {
        const v = await version(id);
        const text = await (await api(API + '/files/' + id + '?alt=media')).text();
        let remote = {}; try { remote = JSON.parse(text || '{}'); } catch (_) { remote = {}; }
        const s = Store.state;
        result = merge(s, remote);
        const localChanged = sig(result.posts) !== sig(s.posts) || sig(result.menus) !== sig(s.menus) || sig(result.categories) !== sig(s.categories || []) || sig(result.quotes) !== sig(s.quotes || []) || JSON.stringify(result.tombs) !== JSON.stringify(s.tombs || {});
        const remoteChanged = sig(result.posts) !== sig(remote.posts || []) || sig(result.menus) !== sig(remote.menus || []) || sig(result.categories) !== sig(remote.categories || []) || sig(result.quotes) !== sig(remote.quotes || []) || JSON.stringify(result.tombs) !== JSON.stringify(remote.tombs || {});
        if (remoteChanged) {
          if (await version(id) !== v) continue; // 그 사이 다른 기기가 올렸으면 다시 받아서 합치기
          const body = JSON.stringify({ app: '정보, 창조 그리고 실천', format: 'ict-notes-sync', version: 2, savedAt: new Date().toISOString(), menus: result.menus, posts: result.posts, categories: result.categories, quotes: result.quotes, tombs: result.tombs });
          await api(UP + '/files/' + id + '?uploadType=media', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
        }
        if (localChanged) {
          await Store.applySynced(result.menus, result.posts, result.tombs, { categories: result.categories, quotes: result.quotes });
          if (window.App) { App.renderNav(); if (!/^#\/(edit|new)\//.test(location.hash)) App.go(); }
        }
        break;
      }
      cfg.base = {}; result.posts.concat(result.menus, result.categories, result.quotes).forEach((x) => { cfg.base[x.id] = x.updatedAt; });
      cfg.lastSyncAt = new Date().toISOString(); saveCfg();
      setStatus('ok');
      if (result.conflicts) UI.toast(`다른 기기에서 같은 글을 고쳐서, 예전 판 ${result.conflicts}개를 휴지통에 보관했어요.`);
    } catch (e) {
      console.error(e);
      if (e.login) setStatus('login'); else if (!navigator.onLine) setStatus('offline'); else setStatus('error', e.message);
      if (interactive && !e.login) UI.toast('동기화하지 못했어요: ' + e.message);
    } finally {
      busy = false;
      if (again) { again = false; schedule(1500); }
    }
  }
  function schedule(ms) { clearTimeout(timer); if (cfg.connected) timer = setTimeout(() => syncNow(false), ms); }

  // ---- 연결·끊기 ----
  async function connect(clientId) {
    cfg.clientId = (clientId || cfg.clientId || '').trim(); saveCfg();
    await login(true);
    cfg.connected = true; cfg.base = {}; cfg.fileId = null; saveCfg();
    await syncNow(true);
  }
  function disconnect() {
    if (token && window.google && google.accounts) { try { google.accounts.oauth2.revoke(token, () => {}); } catch (_) {} }
    token = null; cfg.connected = false; cfg.fileId = null; cfg.base = {}; saveCfg(); setStatus('off');
  }

  function start() {
    Store.onChange(() => { if (cfg.connected && hasToken()) { setStatus('wait'); schedule(4000); } });
    window.addEventListener('online', () => schedule(1000));
    window.addEventListener('offline', () => { if (cfg.connected) setStatus('offline'); });
    window.addEventListener('hashchange', () => { if (status === 'wait') schedule(1500); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(500); else if (cfg.connected && hasToken() && status === 'wait') syncNow(false); });
    setInterval(() => { if (document.visibilityState === 'visible' && hasToken()) syncNow(false); }, 120000);
    setStatus(cfg.connected ? 'login' : 'off');
  }

  window.Sync = {
    start, connect, disconnect, syncNow, isHttps, label,
    get status() { return status; }, get error() { return lastError; }, get cfg() { return cfg; },
    onStatus: (fn) => watchers.add(fn),
  };
})();
