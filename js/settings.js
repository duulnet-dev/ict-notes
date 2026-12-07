/* 설정: 메뉴 관리, 휴지통, 백업·내보내기, 비밀번호 */
(function () {
  const { esc, $, $$ } = UI;
  const tsel = new Set();

  function render(view, section) {
    const s = Store.state.settings;
    const menus = Store.menus();
    const trash = Store.trash();
    for (const id of Array.from(tsel)) if (!trash.find((p) => p.id === id)) tsel.delete(id);
    const countOf = (id) => Store.postsOf(id).length;
    view.innerHTML = `${UI.mobileBar()}<div class="set-grid">
      <header class="page-head"><div><div class="date"><a href="#/">홈</a></div><h1>설정</h1></div></header>

      <section class="panel" id="sec-menus">
        <div class="panel-head"><h2>메뉴 관리</h2><button type="button" class="btn primary" id="addMenu">${UI.PLUS}메뉴 추가</button></div>
        <p class="desc">손잡이를 끌어 순서를 바꾸고, 이름을 눌러 바로 고칠 수 있어요. 새 메뉴도 같은 글쓰기 화면을 사용해요.</p>
        <ul class="menu-rows" id="menuRows">${menus.map((m) => `<li data-sort-id="${m.id}"><span class="handle" tabindex="0" role="button" aria-label="${esc(m.name)} 순서 변경 (화살표 키)">${UI.HANDLE}</span>
          <input type="text" value="${esc(m.name)}" data-rename="${m.id}" aria-label="메뉴 이름" maxlength="40"><span class="n">글 ${countOf(m.id)}개</span>
          <button type="button" class="icon-btn" data-delmenu="${m.id}" aria-label="${esc(m.name)} 메뉴 삭제" style="color:var(--danger)"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button></li>`).join('')}</ul>
      </section>

      <section class="panel" id="sec-trash">
        <div class="panel-head"><h2>휴지통 <span style="font-size:14px;color:var(--muted);font-weight:400">${trash.length}개</span></h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap">${tsel.size ? `<button type="button" class="btn small" id="tRestoreSel">선택 복원 (${tsel.size})</button><button type="button" class="btn small danger" id="tPurgeSel">선택 영구 삭제</button>` : ''}
          <button type="button" class="btn danger" id="emptyTrash" ${trash.length ? '' : 'disabled'}>휴지통 비우기</button></div></div>
        ${trash.length ? trash.map((p) => `<div class="trash-row"><input type="checkbox" class="chk" data-tsel="${p.id}" ${tsel.has(p.id) ? 'checked' : ''} aria-label="선택">
          <div class="grow"><div>${esc(p.title || (p.menuId === Store.MEMO ? '빈 메모' : '제목 없음'))}</div><div class="m">${p.menuId === Store.MEMO ? '메모장' : esc((Store.menu(p.menuId) || {}).name || p.deletedMenuName || '삭제된 메뉴')} · ${UI.fmtShort(p.deletedAt)} 삭제</div></div>
          <button type="button" class="btn small" data-restore="${p.id}" style="background:var(--accent-soft);border-color:transparent;color:var(--accent-dark)">복원</button>
          <button type="button" class="btn small" data-purge="${p.id}" style="border:0;color:var(--danger)">영구 삭제</button></div>`).join('') : '<p class="desc" style="margin:0">휴지통이 비어 있어요.</p>'}
      </section>

      <section class="panel" id="sec-backup">
        <h2>백업 · 내보내기</h2>
        <p class="desc">글은 이 기기의 브라우저 안에 저장돼요. 브라우저 기록을 지우면 글도 사라질 수 있으니, 드라이브에 연결하지 않았다면 백업 파일을 자주 만들어 두세요.<br>마지막 백업: ${s.lastBackupAt ? UI.fmtLong(s.lastBackupAt) + ' ' + UI.fmtTime(s.lastBackupAt) : '아직 없음'}</p>
        <div class="two">
          <div class="box"><h3>전체 백업</h3><p>모든 메뉴와 글, 그림을 압축 파일(.zip) 하나로 저장해요.</p>
            <p><span class="tag">HTML</span>읽기용 · 브라우저에서 바로 열림<br><span class="tag">JSON</span>복원용 · 이 앱으로 다시 불러오기<br><span class="tag">그림</span>사진·손그림 원본 파일</p>
            <label class="inline"><button type="button" class="switch" role="switch" id="remind" aria-checked="${s.backupReminder}" aria-label="일주일마다 백업 알림"></button>일주일마다 백업 알림</label>
            <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn primary" id="doBackup">백업 파일 만들기</button><button type="button" class="btn" id="doRestore">백업에서 복원</button></div>
            <input type="file" id="restoreFile" accept=".zip,.json,application/zip,application/json" hidden></div>
          <div class="box"><h3>문서로 내보내기</h3><p>모든 글이나 메뉴 하나를 PDF 또는 워드(DOCX)로 저장해요. 글 목록에서 여러 개를 골라 내보낼 수도 있어요.</p>
            <div><button type="button" class="btn primary" id="doExport">내보내기</button></div></div>
        </div>
      </section>

      <section class="panel" id="sec-lock">
        <div class="panel-head"><div><h2>비밀번호 잠금</h2><p class="desc" style="margin:0">앱을 열 때 숫자 4자리를 눌러야 해요.</p></div>
          <div style="display:flex;align-items:center;gap:10px">${s.pinHash ? '<button type="button" class="btn" id="changePin">비밀번호 변경</button>' : ''}
          <button type="button" class="switch" role="switch" id="pinSwitch" aria-checked="${!!s.pinHash}" aria-label="비밀번호 잠금 사용"></button></div></div>
      </section>

      <section class="panel" id="sec-drive">
        <div class="panel-head"><div><h2>구글 드라이브 동기화</h2><p class="desc" style="margin:0">글은 언제나 이 기기에 먼저 저장되고, 연결하면 내 구글 드라이브의 「정보창조실천」 폴더와 자동으로 맞춰져요. 앱이 만든 파일만 다루고, 드라이브의 다른 파일은 건드리지 않아요.</p></div></div>
        ${Sync.cfg.connected ? `<p class="desc">상태: <b id="syncState">${esc(Sync.label())}</b>${Sync.cfg.lastSyncAt ? ' · 마지막 동기화 ' + UI.fmtLong(Sync.cfg.lastSyncAt) + ' ' + UI.fmtTime(Sync.cfg.lastSyncAt) : ''}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn primary" id="driveSync">지금 동기화</button><button type="button" class="btn" id="driveOff">연결 끊기</button></div>
          <p class="desc" style="margin:10px 0 0">구글 로그인은 약 1시간 유지돼요. 왼쪽 아래 「드라이브」 버튼이 빨간 점이면 한 번 눌러 다시 연결해 주세요.</p>`
        : !Sync.isHttps() ? `<p class="desc" style="margin:0">지금은 파일로 연 앱이라 연결할 수 없어요. 구글 로그인은 인터넷 주소(https)로 연 앱에서만 돼요.</p>`
        : `<ol class="drive-steps"><li>구글 클라우드에서 만든 <b>OAuth 클라이언트 ID</b>를 아래 칸에 붙여 넣어요. (처음 한 번만)</li><li>「연결하기」를 누르고 구글 계정을 고른 뒤, 드라이브 권한에 체크해 주세요.</li><li>다른 기기에서도 같은 주소로 열어 같은 방법으로 연결하면 글이 맞춰져요.</li></ol>
          <input class="drive-id" id="driveId" type="text" placeholder="예: 1234567890-abc.apps.googleusercontent.com" value="${esc(Sync.cfg.clientId)}" aria-label="OAuth 클라이언트 ID" spellcheck="false" autocomplete="off">
          <div style="margin-top:10px"><button type="button" class="btn primary" id="driveOn">연결하기</button></div>`}
      </section>
    </div>`;

    // 메뉴
    $('#addMenu').onclick = App.addMenuFlow;
    Sortable($('#menuRows'), (ids) => { Store.reorderMenus(ids); App.renderNav(); });
    $$('[data-rename]', view).forEach((inp) => {
      inp.onchange = () => { const v = inp.value.trim(); if (v) { Store.renameMenu(inp.dataset.rename, v); App.renderNav(); UI.toast('메뉴 이름을 바꿨어요.'); } else inp.value = Store.menu(inp.dataset.rename).name; };
      inp.onkeydown = (e) => { if (e.key === 'Enter') inp.blur(); };
    });
    $$('[data-delmenu]', view).forEach((b) => {
      b.onclick = async () => {
        const m = Store.menu(b.dataset.delmenu); const n = countOf(m.id);
        if (Store.menus().length <= 1) { UI.toast('메뉴는 하나 이상 있어야 해요.'); return; }
        if (await UI.confirm(`「${m.name}」 메뉴를 삭제할까요?`, n ? `이 메뉴의 글 ${n}개는 휴지통으로 옮겨져요. 복원하면 같은 이름의 메뉴로 돌아와요.` : '글이 없는 메뉴예요.', '삭제', true)) {
          Store.deleteMenu(m.id); App.renderNav(); render(view); UI.toast('메뉴를 삭제했어요.');
        }
      };
    });

    // 휴지통
    $$('[data-tsel]', view).forEach((c) => { c.onchange = () => { c.checked ? tsel.add(c.dataset.tsel) : tsel.delete(c.dataset.tsel); render(view, 'trash'); }; });
    $$('[data-restore]', view).forEach((b) => { b.onclick = () => { Store.restorePosts([b.dataset.restore]); App.renderNav(); render(view, 'trash'); UI.toast('복원했어요.'); }; });
    $$('[data-purge]', view).forEach((b) => { b.onclick = async () => { if (await UI.confirm('영구 삭제할까요?', '영구 삭제한 글은 되돌릴 수 없어요.', '영구 삭제', true)) { Store.purgePosts([b.dataset.purge]); App.renderNav(); render(view, 'trash'); } }; });
    const rs = $('#tRestoreSel'); if (rs) rs.onclick = () => { Store.restorePosts(Array.from(tsel)); tsel.clear(); App.renderNav(); render(view, 'trash'); UI.toast('복원했어요.'); };
    const ps = $('#tPurgeSel'); if (ps) ps.onclick = async () => { if (await UI.confirm(`${tsel.size}개 글을 영구 삭제할까요?`, '되돌릴 수 없어요.', '영구 삭제', true)) { Store.purgePosts(Array.from(tsel)); tsel.clear(); App.renderNav(); render(view, 'trash'); } };
    $('#emptyTrash').onclick = async () => { if (await UI.confirm('휴지통을 비울까요?', `글 ${trash.length}개가 영구 삭제돼요. 되돌릴 수 없어요.`, '비우기', true)) { Store.purgePosts(trash.map((p) => p.id)); tsel.clear(); App.renderNav(); render(view, 'trash'); } };

    // 백업
    $('#doBackup').onclick = async () => { await Backup.makeBackup(); render(view, 'backup'); };
    $('#doRestore').onclick = () => $('#restoreFile').click();
    $('#restoreFile').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && await Backup.restoreFrom(f)) { App.renderNav(); render(view); } };
    $('#doExport').onclick = () => Backup.exportFlow();
    $('#remind').onclick = () => { s.backupReminder = !s.backupReminder; Store.save(true); $('#remind').setAttribute('aria-checked', s.backupReminder); };

    // 비밀번호
    $('#pinSwitch').onclick = async () => {
      if (s.pinHash) {
        if (!(await Lock.verify())) return;
        s.pinHash = null; await Store.save(true); UI.toast('비밀번호 잠금을 껐어요.');
      } else await Lock.setPin();
      App.renderNav(); render(view, 'lock');
    };
    const cp = $('#changePin'); if (cp) cp.onclick = async () => { if (await Lock.verify()) { await Lock.setPin(); render(view, 'lock'); } };

    // 구글 드라이브
    const don = $('#driveOn'); if (don) don.onclick = async () => {
      const id = $('#driveId').value.trim();
      if (!/\.apps\.googleusercontent\.com$/.test(id)) { UI.toast('클라이언트 ID를 확인해 주세요. …apps.googleusercontent.com 으로 끝나요.'); return; }
      try { await Sync.connect(id); UI.toast('구글 드라이브와 연결했어요.'); } catch (e) { UI.modal({ title: '연결하지 못했어요', text: e.message }); }
      App.renderNav(); render(view, 'drive');
    };
    const dsy = $('#driveSync'); if (dsy) dsy.onclick = async () => { await Sync.syncNow(true); render(view, 'drive'); };
    const doff = $('#driveOff'); if (doff) doff.onclick = async () => { if (await UI.confirm('드라이브 연결을 끊을까요?', '이 기기의 글은 그대로 남고, 드라이브의 파일도 지워지지 않아요. 다시 연결하면 이어서 맞춰져요.', '연결 끊기')) { Sync.disconnect(); render(view, 'drive'); } };

    if (section) { const el = $('#sec-' + section); if (el) el.scrollIntoView({ block: 'start' }); }
  }

  window.Settings = { render };
})();
