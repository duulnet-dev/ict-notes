/* 글쓰기 화면: Tiptap 편집기 위에 우리 도구 모음과 종이 배경을 올립니다. */
(function () {
  const { esc, $, $$ } = UI;
  const T = window.Tiptap;
  let post = null; let view = null; let paper = null; let tools = null; let editor = null;
  let saveTimer = null; let isNew = false;

  const BGS = [['none', '없음'], ['line', '줄'], ['grid', '모눈'], ['manuscript', '원고지']];
  const BG_SIZE_LABEL = [['s', '작게'], ['m', '보통'], ['l', '크게']];
  const SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48];
  const SPACING = [['', '기본'], ['1', '1.0'], ['1.3', '1.3'], ['1.6', '1.6'], ['2', '2.0'], ['2.5', '2.5'], ['3', '3.0']];
  const ICON = {
    undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3',
    left: 'M4 6h16M4 10h10M4 14h16M4 18h10', center: 'M4 6h16M7 10h10M4 14h16M7 18h10', right: 'M4 6h16M10 10h10M4 14h16M10 18h10',
    list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', olist: 'M10 6h10M10 12h10M10 18h10M4 5h1.5v4M4 9h3M4 14.5a1.5 1.5 0 013 0c0 1.5-3 2-3 3.5h3',
    task: 'M4 5h5v5H4zM5.5 7.5l1 1 1.5-2M4 14h5v5H4zM12 7.5h8M12 16.5h8', radio: 'M4 7.5a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0M4 16.5a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0M12 7.5h8M12 16.5h8',
    photo: 'M3 5h18v14H3zM21 16l-5-5-8 8M8.5 10a1.5 1.5 0 100-.01', draw: 'M3 21c3 0 4-2 5-4s3-3 5-1-1 5 2 5 4-4 6-7M14 4l6 6',
    table: 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14M15 5v14', link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1',
    sticker: 'M4 4h11l5 5v11H4zM15 4v5h5M9 14c1 1.5 4 1.5 5 0M9 10h.01M14 10h.01', char: 'M5 18h4l-1-3a5 5 0 118 0l-1 3h4', hr: 'M3 12h18M7 7h10M7 17h10',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', spacing: 'M10 6h10M10 12h10M10 18h10M5 4v16M3 6l2-2 2 2M3 18l2 2 2-2',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;

  // ---- 우리만의 확장 ----
  // 문단별 줄간격
  const ParagraphSpacing = T.Extension.create({
    name: 'paragraphSpacing',
    addGlobalAttributes() {
      return [{ types: ['paragraph', 'heading'], attributes: { lineHeight: { default: null, parseHTML: (el) => el.style.lineHeight || null, renderHTML: (a) => (a.lineHeight ? { style: `line-height: ${a.lineHeight}` } : {}) } } }];
    },
    addCommands() {
      return { setParagraphSpacing: (v) => ({ commands }) => ['paragraph', 'heading'].map((t) => commands.updateAttributes(t, { lineHeight: v || null })).some(Boolean) };
    },
  });
  // 사진: 예전 글의 % 너비도 읽어 들입니다
  const Picture = T.Image.extend({
    addAttributes() {
      const p = this.parent ? this.parent() : {};
      return Object.assign({}, p, {
        width: {
          default: null,
          parseHTML: (el) => { const w = el.getAttribute('width'); if (w) return parseInt(w, 10); const s = el.style.width || ''; if (/%$/.test(s)) return Math.round(parseFloat(s) * 7.5); if (/px$/.test(s)) return parseInt(s, 10); return null; },
          renderHTML: (a) => (a.width ? { width: a.width } : {}),
        },
        height: { default: null, parseHTML: () => null, renderHTML: () => ({}) },
      });
    },
  });
  // 스티커: 글자 사이에 들어가는 작은 그림
  const Sticker = T.Node.create({
    name: 'sticker', group: 'inline', inline: true, atom: true, draggable: true, selectable: true, priority: 110,
    addAttributes() { return { src: { default: null }, alt: { default: '' } }; },
    parseHTML() { return [{ tag: 'img.sticker' }]; },
    renderHTML({ HTMLAttributes }) { return ['img', T.mergeAttributes({ class: 'sticker' }, HTMLAttributes)]; },
  });
  // 라디오버튼 목록: 같은 목록 안에서 하나만 고를 수 있어요
  const RadioList = T.TaskList.extend({
    name: 'radioList',
    addOptions() { return { itemTypeName: 'radioItem', HTMLAttributes: {} }; },
    addCommands() { return { toggleRadioList: () => ({ commands }) => commands.toggleList(this.name, this.options.itemTypeName) }; },
    addKeyboardShortcuts() { return {}; },
    markdownTokenizer: undefined, parseMarkdown: undefined, renderMarkdown: undefined,
  });
  const RadioItem = T.TaskItem.extend({
    name: 'radioItem',
    addOptions() { const p = this.parent ? this.parent() : {}; return Object.assign({}, p, { taskListTypeName: 'radioList', nested: false, a11y: { checkboxLabel: (n, on) => `${on ? '고름' : '안 고름'}: ${n.textContent || ''}` } }); },
    addInputRules() { return []; },
    parseMarkdown: undefined, renderMarkdown: undefined,
    renderHTML({ node, HTMLAttributes }) {
      return ['li', T.mergeAttributes(HTMLAttributes, { 'data-type': this.name }), ['label', ['input', { type: 'radio', checked: node.attrs.checked ? 'checked' : null }], ['span']], ['div', 0]];
    },
    addNodeView() {
      const make = this.parent();
      return (props) => {
        const nv = make(props);
        const input = nv.dom.querySelector('input'); input.type = 'radio'; nv.dom.setAttribute('data-type', 'radioItem');
        input.addEventListener('change', () => {
          const { editor: ed, getPos } = props;
          if (typeof getPos !== 'function') return;
          setTimeout(() => ed.chain().command(({ tr }) => {
            const pos = getPos(); if (typeof pos !== 'number') return false;
            const $pos = tr.doc.resolve(pos); const list = $pos.parent; const start = $pos.start();
            list.forEach((child, offset) => { const p = start + offset; if (p !== pos && child.attrs.checked) tr.setNodeMarkup(p, undefined, Object.assign({}, child.attrs, { checked: false })); });
            return true;
          }).run(), 0);
        });
        return nv;
      };
    },
  });

  function render(v, postId, fresh) {
    destroy();
    view = v; post = Store.post(postId); isNew = !!fresh;
    if (!post || post.deletedAt) { location.hash = '#/'; return; }
    const menus = Store.menus();
    view.innerHTML = `<div class="editor-page">
      <div class="ed-top">
        <a href="#/menu/${post.menuId}" class="btn small" style="border:0" id="edBack">${UI.BACK}목록</a>
        <label><span class="lbl">메뉴</span> <select id="edMenu" aria-label="메뉴">${menus.map((m) => `<option value="${m.id}" ${m.id === post.menuId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
        <span class="spacer"></span>
        <span class="status" id="edStatus">${post.updatedAt !== post.createdAt ? '저장됨 · ' + UI.fmtTime(post.updatedAt) : ''}</span>
        <button type="button" class="icon-btn" id="edDelete" aria-label="휴지통으로" title="휴지통으로" style="color:var(--danger)">${svg('trash')}</button>
        <button type="button" class="btn primary" id="edDone">저장</button>
      </div>
      <div class="ed-tools" id="edTools">
        <div class="tb" role="toolbar" aria-label="글자 서식">
          <button type="button" class="tool" data-act="undo" aria-label="되돌리기" title="되돌리기 (Ctrl+Z)">${svg('undo')}</button>
          <button type="button" class="tool" data-act="redo" aria-label="다시 하기" title="다시 하기 (Ctrl+Y)">${svg('redo')}</button>
          <span class="sep"></span>
          <button type="button" class="font-btn" data-pop="font" aria-haspopup="true"><span id="fontLabel"></span><svg viewBox="0 0 24 24" style="width:12px;height:12px"><path d="M6 9l6 6 6-6"/></svg></button>
          <select id="edSize" aria-label="글자 크기" title="글자 크기"><option value="">크기</option>${SIZES.map((s) => `<option value="${s}">${s}</option>`).join('')}<option value="unset">기본</option></select>
          <span class="sep"></span>
          <button type="button" class="fmt" data-act="bold" data-mark="bold" aria-label="굵게" title="굵게 (Ctrl+B)" aria-pressed="false"><b>B</b></button>
          <button type="button" class="fmt" data-act="italic" data-mark="italic" aria-label="기울임" title="기울임 (Ctrl+I)" aria-pressed="false"><i style="font-family:serif">I</i></button>
          <button type="button" class="fmt" data-act="underline" data-mark="underline" aria-label="밑줄" title="밑줄 (Ctrl+U)" aria-pressed="false"><u>U</u></button>
          <button type="button" class="fmt" data-act="strike" data-mark="strike" aria-label="취소선" title="취소선" aria-pressed="false"><s>S</s></button>
          <label class="color-tool" title="글자 색"><span style="font-size:15px;line-height:1">가</span><span class="bar" id="fgBar" style="background:#B5562F"></span><input type="color" id="fgColor" value="#B5562F" aria-label="글자 색"></label>
          <label class="color-tool" title="글자 배경색"><span class="hl" id="hlBar" style="background:#F5E08A">가</span><input type="color" id="hlColor" value="#F5E08A" aria-label="글자 배경색"></label>
          <button type="button" class="fmt" data-act="clearColor" aria-label="색 지우기" title="글자 색·배경색 지우기" style="font-size:12px;width:auto;padding:0 6px">색 지움</button>
          <span class="sep"></span>
          <button type="button" class="fmt" data-align="left" aria-label="왼쪽 정렬" title="왼쪽 정렬" aria-pressed="false">${svg('left')}</button>
          <button type="button" class="fmt" data-align="center" aria-label="가운데 정렬" title="가운데 정렬" aria-pressed="false">${svg('center')}</button>
          <button type="button" class="fmt" data-align="right" aria-label="오른쪽 정렬" title="오른쪽 정렬" aria-pressed="false">${svg('right')}</button>
          <span class="sep"></span>
          <label style="display:inline-flex;align-items:center;gap:4px;color:var(--ink-2)" title="줄간격 (커서가 있는 문단, 또는 고른 문단들에 적용)">${svg('spacing')}<select id="edSpacing" class="lh-sel" aria-label="문단 줄간격">${SPACING.map(([v, l]) => `<option value="${v}">줄간격 ${l}</option>`).join('')}</select></label>
        </div>
        <div class="tb" role="toolbar" aria-label="목록과 넣기">
          <button type="button" class="fmt" data-act="bullet" data-node="bulletList" aria-label="점 목록" title="점 목록" aria-pressed="false">${svg('list')}</button>
          <button type="button" class="fmt" data-act="ordered" data-node="orderedList" aria-label="번호 목록" title="번호 목록" aria-pressed="false">${svg('olist')}</button>
          <button type="button" class="tool" data-act="task" data-node="taskList" aria-pressed="false" title="할 일 목록 (체크박스)">${svg('task')}할 일</button>
          <button type="button" class="tool" data-act="radio" data-node="radioList" aria-pressed="false" title="하나만 고르는 목록 (라디오버튼)">${svg('radio')}고르기</button>
          <span class="sep"></span>
          <button type="button" class="tool" id="insPhoto">${svg('photo')}사진</button>
          <button type="button" class="tool" id="insDraw">${svg('draw')}그리기</button>
          <button type="button" class="tool" data-pop="table">${svg('table')}표</button>
          <button type="button" class="tool" id="insLink">${svg('link')}링크</button>
          <button type="button" class="tool" data-pop="sticker">${svg('sticker')}스티커</button>
          <button type="button" class="tool" data-pop="char">${svg('char')}특수문자</button>
          <button type="button" class="tool" data-act="hr">${svg('hr')}구분선</button>
        </div>
        <div class="tb" role="toolbar" aria-label="글쓰기 배경">
          <span style="font-size:13px;color:var(--muted);margin:0 4px">배경</span>
          ${BGS.map(([k, l]) => `<button type="button" class="bg-pick" data-bg="${k}" aria-pressed="false"><i class="bg-${k}"></i>${l}</button>`).join(' ')}
          <span class="sep"></span>
          <span style="font-size:13px;color:var(--muted);margin:0 4px">크기</span>
          <div class="seg" role="group" aria-label="배경 크기">${BG_SIZE_LABEL.map(([k, l]) => `<button type="button" data-bgsize="${k}" aria-pressed="false">${l}</button>`).join('')}</div>
        </div>
        <input type="file" id="photoFile" accept="image/*" multiple hidden>
      </div>
      <div class="ed-body">
        <div class="paper" id="paper">
          <input class="title" id="edTitle" type="text" placeholder="제목" value="${esc(post.title)}" aria-label="제목" style="font-family:inherit">
          <div class="when">${UI.fmtLong(post.createdAt)}</div>
          <div id="editorHost"></div>
        </div>
      </div></div>`;
    paper = $('#paper'); tools = $('#edTools');
    applyLook();
    editor = new T.Editor({
      element: $('#editorHost'),
      extensions: [
        T.StarterKit.configure({ link: { openOnClick: false, autolink: true, defaultProtocol: 'https' }, heading: { levels: [1, 2, 3] } }),
        T.TextStyle, T.Color, T.FontFamily, T.FontSize, T.BackgroundColor,
        T.TextAlign.configure({ types: ['heading', 'paragraph'] }),
        ParagraphSpacing,
        Picture.configure({ allowBase64: true, resize: { enabled: true, directions: ['top-left', 'top-right', 'bottom-left', 'bottom-right'], minWidth: 40, alwaysPreserveAspectRatio: true } }),
        Sticker,
        T.TableKit.configure({ table: { resizable: true } }),
        T.TaskList, T.TaskItem.configure({ nested: true, a11y: { checkboxLabel: (n, on) => `${on ? '완료' : '할 일'}: ${n.textContent || ''}` } }),
        RadioList, RadioItem,
        T.Placeholder.configure({ placeholder: '여기에 내용을 적어 보세요.' }),
      ],
      content: post.html || '',
      editorProps: {
        attributes: { class: 'content', 'aria-label': '본문' },
        handlePaste: (v2, e) => { const f = Array.from((e.clipboardData && e.clipboardData.files) || []).filter((x) => x.type.startsWith('image/')); if (!f.length) return false; f.forEach(insertImageFile); return true; },
        handleDrop: (v2, e) => { const f = Array.from((e.dataTransfer && e.dataTransfer.files) || []).filter((x) => x.type.startsWith('image/')); if (!f.length) return false; e.preventDefault(); f.forEach(insertImageFile); return true; },
        handleKeyDown: (v2, e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveNow(); UI.toast('저장했어요.'); return true; } return false; },
      },
      onUpdate: markDirty,
      onSelectionUpdate: paintState,
      onTransaction: paintState,
    });
    window.currentEditor = editor;
    bind();
    paintState();
    if (isNew) setTimeout(() => $('#edTitle').focus(), 50);
  }

  function applyLook() {
    UI.loadPostFonts(post);
    paper.className = 'paper bg-' + post.bg;
    paper.setAttribute('style', `font-family:${UI.fontCss(post.font)};${UI.paperVars(post)}`);
    $('#fontLabel').textContent = UI.fontName(post.font); $('#fontLabel').style.fontFamily = UI.fontCss(post.font);
    $$('[data-bg]', tools).forEach((b) => b.setAttribute('aria-pressed', b.dataset.bg === post.bg));
    $$('[data-bgsize]', tools).forEach((b) => b.setAttribute('aria-pressed', b.dataset.bgsize === (post.bgSize || 'm')));
  }
  function paintState() {
    if (!editor || !tools) return;
    $$('[data-mark]', tools).forEach((b) => b.setAttribute('aria-pressed', editor.isActive(b.dataset.mark)));
    $$('[data-node]', tools).forEach((b) => b.setAttribute('aria-pressed', editor.isActive(b.dataset.node)));
    $$('[data-align]', tools).forEach((b) => b.setAttribute('aria-pressed', editor.isActive({ textAlign: b.dataset.align })));
    const lh = editor.getAttributes('paragraph').lineHeight || editor.getAttributes('heading').lineHeight || '';
    const sel = $('#edSpacing'); if (sel && document.activeElement !== sel) sel.value = SPACING.some(([v]) => v === String(lh)) ? String(lh) : '';
  }

  // ---- 저장 ----
  function markDirty() { const st = $('#edStatus'); if (st) st.textContent = '저장 중…'; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 600); }
  function saveNow() {
    clearTimeout(saveTimer);
    if (!post || !editor) return;
    Store.updatePost(post.id, { title: $('#edTitle').value.trim(), html: editor.getHTML() });
    const st = $('#edStatus'); if (st) st.textContent = '저장됨 · ' + UI.fmtTime(new Date().toISOString());
  }
  function destroy() { if (editor) { editor.destroy(); editor = null; } closePop(); }
  // 화면을 떠날 때: 빈 새 글은 지웁니다
  function leave() {
    if (!post) return;
    saveNow();
    const p = Store.post(post.id);
    if (p && !p.title && editor && editor.isEmpty) Store.purgePosts([p.id]);
    destroy(); post = null;
    Store.save(true);
  }

  // ---- 연결 ----
  const c = () => editor.chain().focus();
  // 그림·스티커가 골라져 있을 때 새로 넣으면 바꿔치지 않고 그 뒤에 넣어요
  const c2 = () => { const sel = editor.state.selection; return sel.node ? c().setTextSelection(sel.to) : c(); };
  const ACT = {
    undo: () => c().undo().run(), redo: () => c().redo().run(),
    bold: () => c().toggleBold().run(), italic: () => c().toggleItalic().run(), underline: () => c().toggleUnderline().run(), strike: () => c().toggleStrike().run(),
    clearColor: () => c().unsetColor().unsetBackgroundColor().run(),
    bullet: () => c().toggleBulletList().run(), ordered: () => c().toggleOrderedList().run(),
    task: () => c().toggleTaskList().run(), radio: () => c().toggleRadioList().run(),
    hr: () => c().setHorizontalRule().run(),
  };
  function bind() {
    $('#edTitle').addEventListener('input', markDirty);
    $('#edTitle').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); editor.commands.focus('start'); } });
    $('#edDone').onclick = async () => { saveNow(); await Store.save(true); UI.toast('저장했어요.'); location.hash = '#/menu/' + post.menuId; };
    $('#edBack').onclick = () => saveNow();
    $('#edDelete').onclick = async () => {
      if (await UI.confirm('이 글을 휴지통으로 옮길까요?', '휴지통에서 다시 복원할 수 있어요.', '휴지통으로')) {
        const mid = post.menuId; saveNow(); Store.trashPosts([post.id]); destroy(); post = null; App.renderNav(); location.hash = '#/menu/' + mid; UI.toast('휴지통으로 옮겼어요.');
      }
    };
    $('#edMenu').onchange = (e) => { saveNow(); Store.movePosts([post.id], e.target.value); post = Store.post(post.id); $('#edBack').href = '#/menu/' + post.menuId; App.renderNav(); UI.toast(Store.menu(post.menuId).name + '(으)로 옮겼어요.'); };

    tools.addEventListener('mousedown', (e) => { if (e.target.closest('button') && !e.target.closest('input,select')) e.preventDefault(); });
    $$('[data-act]', tools).forEach((b) => { b.onclick = () => ACT[b.dataset.act](); });
    $$('[data-align]', tools).forEach((b) => { b.onclick = () => c().setTextAlign(b.dataset.align).run(); });
    $('#edSize').onchange = (e) => { const v = e.target.value; if (v === 'unset') c().unsetFontSize().run(); else if (v) c().setFontSize(v + 'px').run(); e.target.value = ''; };
    $('#edSpacing').onchange = (e) => { c().setParagraphSpacing(e.target.value).run(); };
    $('#fgColor').addEventListener('input', (e) => { $('#fgBar').style.background = e.target.value; });
    $('#fgColor').addEventListener('change', (e) => c().setColor(e.target.value).run());
    $('#hlColor').addEventListener('input', (e) => { $('#hlBar').style.background = e.target.value; });
    $('#hlColor').addEventListener('change', (e) => c().setBackgroundColor(e.target.value).run());
    $$('[data-bg]', tools).forEach((b) => { b.onclick = () => { post.bg = b.dataset.bg; Store.updatePost(post.id, { bg: post.bg }); applyLook(); }; });
    $$('[data-bgsize]', tools).forEach((b) => { b.onclick = () => { post.bgSize = b.dataset.bgsize; Store.updatePost(post.id, { bgSize: post.bgSize }); applyLook(); }; });
    $$('[data-pop]', tools).forEach((b) => { b.onclick = () => togglePop(b.dataset.pop, b); });
    $('#insPhoto').onclick = () => $('#photoFile').click();
    $('#photoFile').onchange = async (e) => { for (const f of e.target.files) await insertImageFile(f); e.target.value = ''; };
    $('#insDraw').onclick = async () => { const src = await UI.drawDialog(); if (src) c2().setImage({ src, alt: '손그림', width: Math.round(hostWidth() * 0.7) }).run(); };
    $('#insLink').onclick = linkFlow;
  }
  const hostWidth = () => ($('#editorHost') && $('#editorHost').getBoundingClientRect().width) || 700;

  // ---- 팝오버 (글꼴, 표, 스티커, 특수문자) ----
  let popEl = null; let popKind = null;
  function closePop() { if (popEl) popEl.remove(); popEl = null; popKind = null; document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', escClose); }
  function outside(e) { if (popEl && !popEl.contains(e.target) && !e.target.closest('[data-pop]')) closePop(); }
  function escClose(e) { if (e.key === 'Escape') closePop(); }
  function togglePop(kind, btn) {
    if (popKind === kind) return closePop();
    closePop();
    popKind = kind; popEl = document.createElement('div'); popEl.className = 'pop'; popEl.setAttribute('role', 'dialog');
    popEl.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    ({ font: buildFont, table: buildTable, sticker: () => buildSticker(UI.STICKER_CATS[0]), char: () => buildChars(Object.keys(UI.CHARS)[0]) })[kind]();
    tools.appendChild(popEl);
    const tb = tools.getBoundingClientRect(); const br = btn.getBoundingClientRect();
    popEl.style.top = (br.bottom - tb.top + 6) + 'px';
    popEl.style.left = Math.max(8, Math.min(br.left - tb.left, tb.width - popEl.offsetWidth - 8)) + 'px';
    setTimeout(() => { document.addEventListener('mousedown', outside, true); document.addEventListener('keydown', escClose); }, 0);
  }
  function buildFont() {
    UI.loadFontPreviews();
    popEl.setAttribute('aria-label', '글꼴 선택');
    popEl.innerHTML = `<h4>글꼴 20종<small>글자를 고르고 누르면 그 부분만, 아니면 글 전체가 바뀌어요</small></h4><div class="font-grid">${UI.FONTS.map(([f, n, k]) => `<button type="button" data-font="${f}" aria-pressed="${post.font === f}"><span class="n" style="font-family:'${f}','pv ${f}',${UI.fontCss(f)}">${n}</span><span class="k">${k}</span></button>`).join('')}</div>`;
    $$('[data-font]', popEl).forEach((b) => {
      b.onclick = () => {
        const f = b.dataset.font;
        UI.loadFonts([f]);
        if (!editor.state.selection.empty) c().setFontFamily(`'${f}'`).run();
        else { post.font = f; Store.updatePost(post.id, { font: f }); applyLook(); }
        closePop();
      };
    });
  }
  function buildTable() {
    popEl.setAttribute('aria-label', '표');
    popEl.innerHTML = `<h4>표 넣기 <small id="tblSize">칸 수를 고르세요</small></h4><div class="table-pick">${Array.from({ length: 36 }, (_, i) => `<span data-r="${Math.floor(i / 6) + 1}" data-c="${(i % 6) + 1}"></span>`).join('')}</div>
      <div class="row"><button type="button" class="btn small" data-t="addRowAfter">아래에 행 추가</button><button type="button" class="btn small" data-t="addColumnAfter">오른쪽에 열 추가</button><button type="button" class="btn small" data-t="deleteRow">행 삭제</button><button type="button" class="btn small" data-t="deleteColumn">열 삭제</button><button type="button" class="btn small" data-t="toggleHeaderRow">머리 행</button><button type="button" class="btn small" data-t="mergeOrSplit">칸 합치기/나누기</button><button type="button" class="btn small danger" data-t="deleteTable">표 삭제</button></div>`;
    const cells = $$('.table-pick span', popEl);
    $('.table-pick', popEl).addEventListener('mouseover', (e) => { const s = e.target.closest('span'); if (!s) return; cells.forEach((x) => x.classList.toggle('on', +x.dataset.r <= +s.dataset.r && +x.dataset.c <= +s.dataset.c)); $('#tblSize', popEl).textContent = `${s.dataset.r} × ${s.dataset.c}`; });
    $('.table-pick', popEl).addEventListener('click', (e) => { const s = e.target.closest('span'); if (!s) return; c().insertTable({ rows: +s.dataset.r, cols: +s.dataset.c, withHeaderRow: false }).run(); closePop(); });
    $$('[data-t]', popEl).forEach((b) => { b.onclick = () => { if (!c()[b.dataset.t]().run()) UI.toast('먼저 표 안의 칸을 눌러 주세요.'); }; });
  }
  function buildSticker(cat) {
    popEl.setAttribute('aria-label', '스티커');
    const list = UI.STICKERS.map((s, i) => [s, i]).filter(([s]) => s.cat === cat);
    popEl.innerHTML = `<h4>스티커 <small>모두 ${UI.STICKERS.length}개</small></h4><div class="sticker-tabs char-tabs">${UI.STICKER_CATS.map((k) => `<button type="button" data-stab="${k}" aria-pressed="${k === cat}">${k}</button>`).join('')}</div>
      <div class="sticker-grid">${list.map(([s, i]) => `<button type="button" data-s="${i}" aria-label="${esc(s.name)}" title="${esc(s.name)}"><img src="${UI.stickerSrc(s)}" alt=""></button>`).join('')}</div>`;
    $$('[data-stab]', popEl).forEach((b) => { b.onclick = () => buildSticker(b.dataset.stab); });
    $$('[data-s]', popEl).forEach((b) => { b.onclick = () => { const s = UI.STICKERS[+b.dataset.s]; c2().insertContent({ type: 'sticker', attrs: { src: UI.stickerSrc(s), alt: s.name } }).run(); }; });
  }
  function buildChars(tab) {
    popEl.setAttribute('aria-label', '특수문자');
    popEl.innerHTML = `<div class="char-tabs">${Object.keys(UI.CHARS).map((k) => `<button type="button" data-tab="${k}" aria-pressed="${k === tab}">${k}</button>`).join('')}</div><div class="char-grid">${UI.CHARS[tab].map((ch) => `<button type="button" data-ch="${esc(ch)}">${esc(ch)}</button>`).join('')}</div>`;
    $$('[data-tab]', popEl).forEach((b) => { b.onclick = () => buildChars(b.dataset.tab); });
    $$('[data-ch]', popEl).forEach((b) => { b.onclick = () => c2().insertContent(b.dataset.ch).run(); });
  }

  // ---- 링크 ----
  async function linkFlow() {
    const { from, to } = editor.state.selection; const hasSel = from !== to;
    const prev = editor.getAttributes('link').href || '';
    const r = await UI.modal({
      title: '링크 넣기',
      body: `<form><label class="field">주소<input type="url" name="u" placeholder="https://" value="${esc(prev)}"></label>${hasSel || prev ? '' : '<label class="field">보일 글자<input type="text" name="t" placeholder="비워 두면 주소가 보여요"></label>'}</form>`,
      buttons: [{ label: '취소', value: null }, ...(prev ? [{ label: '링크 지우기', value: { remove: true } }] : []), { label: '넣기', kind: 'primary', value: (root) => ({ u: $('[name=u]', root).value.trim(), t: ($('[name=t]', root) || {}).value }) }],
    });
    if (!r) return;
    if (r.remove) { c().extendMarkRange('link').unsetLink().run(); return; }
    if (!r.u) return;
    const href = /^(https?:|mailto:|tel:)/i.test(r.u) ? r.u : 'https://' + r.u;
    if (hasSel || prev) c().extendMarkRange('link').setLink({ href }).run();
    else c().insertContent({ type: 'text', text: r.t || href, marks: [{ type: 'link', attrs: { href } }] }).insertContent(' ').run();
  }

  // ---- 사진 ----
  function readAsDataURL(file) { return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); }); }
  function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
  async function shrink(file) {
    const src = await readAsDataURL(file);
    if (file.type === 'image/gif' || file.type === 'image/svg+xml') return src;
    const img = await loadImg(src); const max = 1600;
    if (img.width <= max && file.size < 900000) return src;
    const k = Math.min(1, max / img.width); const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return file.type === 'image/png' ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.85);
  }
  async function insertImageFile(file) {
    try { const src = await shrink(file); c2().setImage({ src, width: Math.round(hostWidth() * 0.6) }).run(); }
    catch (e) { UI.toast('사진을 넣지 못했어요.'); }
  }

  window.Editor = { render, leave, saveNow };
})();
