/* 화면 공통 도구: 알림, 대화상자, 날짜, 글꼴·스티커 목록 */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }

  // 대화상자: body는 HTML 문자열, buttons [{label, value, kind}]
  function modal({ title, text, body, buttons, wide, onOpen }) {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'modal-back';
      back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${body || ''}
        <div class="actions">${(buttons || [{ label: '확인', value: true, kind: 'primary' }]).map((b, i) => `<button type="button" class="btn ${b.kind || ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
      const btns = buttons || [{ label: '확인', value: true, kind: 'primary' }];
      const close = (v) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') close(null); };
      back.addEventListener('click', (e) => {
        if (e.target === back) return close(null);
        const b = e.target.closest('[data-i]');
        if (b) { const def = btns[+b.dataset.i]; close(typeof def.value === 'function' ? def.value(back) : def.value); }
      });
      back.addEventListener('submit', (e) => { e.preventDefault(); const p = btns.find((b) => b.kind === 'primary'); if (p) close(typeof p.value === 'function' ? p.value(back) : p.value); });
      document.addEventListener('keydown', onKey);
      $('#modalRoot').appendChild(back);
      const first = $('input,select,textarea', back) || $('.btn.primary', back);
      if (first) setTimeout(() => first.focus(), 30);
      if (onOpen) onOpen(back, close);
    });
  }
  const confirm = (title, text, okLabel, danger) => modal({ title, text, buttons: [{ label: '취소', value: false }, { label: okLabel || '확인', value: true, kind: danger ? 'primary danger-fill' : 'primary' }] });
  const ask = (title, label, value, okLabel) => modal({
    title,
    body: `<form><label class="field">${esc(label)}<input type="text" name="v" value="${esc(value || '')}" maxlength="40"></label></form>`,
    buttons: [{ label: '취소', value: null }, { label: okLabel || '확인', kind: 'primary', value: (root) => $('input', root).value.trim() || null }],
  });
  function chooseMenu(title, excludeId) {
    const list = Store.menus().filter((m) => m.id !== excludeId);
    if (!list.length) { toast('옮길 수 있는 다른 메뉴가 없어요.'); return Promise.resolve(null); }
    return modal({
      title,
      body: `<div class="choice-list">${list.map((m, i) => `<label><input type="radio" name="m" class="chk" value="${m.id}" ${i === 0 ? 'checked' : ''}>${esc(m.name)}</label>`).join('')}</div>`,
      buttons: [{ label: '취소', value: null }, { label: '확인', kind: 'primary', value: (root) => ($('input:checked', root) || {}).value || null }],
    });
  }

  const pad = (n) => String(n).padStart(2, '0');
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  function fmtLong(iso) { const d = new Date(iso); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일`; }
  function fmtShort(iso) { const d = new Date(iso); const n = new Date(); return d.getFullYear() === n.getFullYear() ? `${d.getMonth() + 1}월 ${d.getDate()}일` : `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; }
  function fmtTime(iso) { const d = new Date(iso); const h = d.getHours(); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(d.getMinutes())}`; }
  function fmtStamp(d) { d = d || new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`; }

  const scratch = document.createElement('div');
  function excerpt(html, n) { scratch.innerHTML = html || ''; const t = scratch.textContent.replace(/\s+/g, ' ').trim(); return t.length > (n || 90) ? t.slice(0, n || 90) + '…' : t; }
  function firstImage(html) { const m = /<img[^>]+src="(data:image\/(?:png|jpeg|webp)[^"]+)"/.exec(html || ''); return m && !/class="sticker"/.test(m[0]) ? m[1] : null; }

  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  const HANDLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';
  const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const PEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>';
  const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

  function mobileBar() {
    return `<div class="mobile-bar"><button type="button" class="icon-btn" data-open-side aria-label="메뉴 열기"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button><a href="#/" class="brand">정보, 창조 그리고 실천</a></div>`;
  }

  const FONTS = [
    ['Gowun Batang', '고운바탕', '명조'], ['Nanum Myeongjo', '나눔명조', '명조'], ['Noto Serif KR', '본명조', '명조'], ['Song Myung', '송명', '명조'],
    ['Noto Sans KR', '본고딕', '고딕'], ['Nanum Gothic', '나눔고딕', '고딕'], ['Gowun Dodum', '고운돋움', '고딕'], ['Sunflower', '해바라기', '고딕'],
    ['Nanum Pen Script', '나눔손글씨 펜', '손글씨'], ['Nanum Brush Script', '나눔손글씨 붓', '손글씨'], ['Gaegu', '개구', '손글씨'], ['Gamja Flower', '감자꽃', '손글씨'],
    ['Hi Melody', '하이멜로디', '손글씨'], ['Poor Story', '푸어스토리', '손글씨'], ['Single Day', '싱글데이', '손글씨'], ['East Sea Dokdo', '동해독도', '손글씨'],
    ['Do Hyeon', '도현', '제목'], ['Jua', '주아', '제목'], ['Yeon Sung', '연성', '제목'], ['Dokdo', '독도', '제목'],
  ];
  const fontCss = (f) => `'${f}', 'Gowun Batang', serif`;
  const fontName = (f) => (FONTS.find((x) => x[0] === f) || FONTS[0])[1];

  // ---- 글꼴은 쓸 때만 불러오기: 처음엔 고운바탕·본고딕만, 나머지는 글에 쓰였거나 고를 때 불러옵니다 ----
  const FONT_AXES = { 'Gowun Batang': ':wght@400;700', 'Noto Sans KR': ':wght@400;500;700', 'Sunflower': ':wght@300' };
  const fontParam = (f) => 'family=' + f.replace(/ /g, '+') + (FONT_AXES[f] || '');
  const fontUrl = (list) => 'https://fonts.googleapis.com/css2?' + list.map(fontParam).join('&') + '&display=swap';
  const loadedFonts = new Set(['Gowun Batang', 'Noto Sans KR']);
  function loadFonts(list) {
    const need = Array.from(new Set(list)).filter((f) => f && !loadedFonts.has(f) && FONTS.some((x) => x[0] === f));
    if (!need.length) return;
    need.forEach((f) => loadedFonts.add(f));
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = fontUrl(need); document.head.appendChild(l);
  }
  function fontsIn(html) { return FONTS.map((x) => x[0]).filter((f) => html && html.includes(f)); }
  function postFonts(posts) { const out = new Set(['Gowun Batang', 'Noto Sans KR']); posts.forEach((p) => { if (p.font) out.add(p.font); fontsIn(p.html).forEach((f) => out.add(f)); }); return Array.from(out); }
  function loadPostFonts(posts) { loadFonts(postFonts(Array.isArray(posts) ? posts : [posts])); }
  // 글꼴 고르기 창의 미리보기: 글꼴 이름 글자만 담은 아주 작은 글꼴을 'pv ' 이름으로 불러와요 (본 글꼴과 섞이지 않게)
  let previewDone = false;
  function loadFontPreviews() {
    if (previewDone) return; previewDone = true;
    const rest = FONTS.filter((x) => !loadedFonts.has(x[0]));
    if (!rest.length) return;
    const text = Array.from(new Set(rest.map((x) => x[1]).join(''))).join('');
    fetch(fontUrl(rest.map((x) => x[0])) + '&text=' + encodeURIComponent(text)).then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((css) => { const st = document.createElement('style'); st.textContent = css.replace(/font-family:\s*'([^']+)'/g, "font-family: 'pv $1'"); document.head.appendChild(st); })
      .catch(() => { previewDone = false; });
  }

  // ---- 스티커 100개: 모양 25가지 × 색 4가지 ----
  const PALETTES = [
    { n: '노랑', f: '#F7D26A', s: '#A8790F', a: '#FFF3C4' },
    { n: '분홍', f: '#F4A7B9', s: '#B04466', a: '#FFE1E8' },
    { n: '초록', f: '#A9D3A0', s: '#44703B', a: '#E3F2DE' },
    { n: '하늘', f: '#A8CBEA', s: '#3F6F99', a: '#E2EFFA' },
  ];
  const sw = (s, w) => `fill="none" stroke="${s}" stroke-width="${w || 1.5}" stroke-linecap="round" stroke-linejoin="round"`;
  const face = (p) => `<circle cx="12" cy="12" r="10" fill="${p.f}" stroke="${p.s}" stroke-width="1.4"/>`;
  const eyes = (p) => `<circle cx="9" cy="10" r="1.2" fill="${p.s}"/><circle cx="15" cy="10" r="1.2" fill="${p.s}"/>`;
  const cheeks = (p) => `<circle cx="6.8" cy="13.6" r="1.4" fill="${p.a}"/><circle cx="17.2" cy="13.6" r="1.4" fill="${p.a}"/>`;
  const smile = (p) => `<path d="M8 14.5c1.2 1.6 2.4 2.2 4 2.2s2.8-.6 4-2.2" ${sw(p.s)}/>`;
  const cloudD = 'M7 18h10a4 4 0 000-8 5 5 0 00-9.6-1.5A3.5 3.5 0 007 18z';
  const SHAPES = [
    ['표정', '웃음', (p) => face(p) + eyes(p) + cheeks(p) + smile(p)],
    ['표정', '활짝', (p) => face(p) + `<path d="M7.5 10.5q1.5-2 3 0M13.5 10.5q1.5-2 3 0" ${sw(p.s)}/><path d="M7.5 13.5h9a4.5 4.5 0 01-9 0z" fill="${p.s}"/>`],
    ['표정', '윙크', (p) => face(p) + `<circle cx="9" cy="10" r="1.2" fill="${p.s}"/><path d="M13.5 10.2h3" ${sw(p.s)}/>` + cheeks(p) + smile(p)],
    ['표정', '슬픔', (p) => face(p) + eyes(p) + `<path d="M8.5 16.5c1-1.4 2.2-2 3.5-2s2.5.6 3.5 2" ${sw(p.s)}/><path d="M16.6 12.2c0 1 .8 1.7.8 2.2a.8.8 0 01-1.6 0c0-.5.8-1.2.8-2.2z" fill="#6FA8DC"/>`],
    ['표정', '사랑', (p) => face(p) + `<path d="M9 12.2s-2.3-1.3-2.3-2.9a1.15 1.15 0 012.3-.3 1.15 1.15 0 012.3.3c0 1.6-2.3 2.9-2.3 2.9zM15 12.2s-2.3-1.3-2.3-2.9a1.15 1.15 0 012.3-.3 1.15 1.15 0 012.3.3c0 1.6-2.3 2.9-2.3 2.9z" fill="#E0506A"/>` + smile(p)],
    ['기호', '별', (p) => `<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill="${p.f}" ${sw(p.s, 1.4).replace('fill="none" ', '')}/>`],
    ['기호', '하트', (p) => `<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" fill="${p.f}" ${sw(p.s, 1.4).replace('fill="none" ', '')}/><path d="M8.2 8.6a1.8 1.8 0 011.8-1.2" ${sw('#fff', 1.2)}/>`],
    ['기호', '체크', (p) => `<circle cx="12" cy="12" r="9.5" fill="${p.f}" stroke="${p.s}" stroke-width="1.4"/><path d="M7.5 12.3l3 3 6-6.3" ${sw(p.s, 2)}/>`],
    ['기호', '느낌표', (p) => `<circle cx="12" cy="12" r="9.5" fill="${p.f}" stroke="${p.s}" stroke-width="1.4"/><path d="M12 7v6.5M12 16.8v.01" ${sw(p.s, 2.2)}/>`],
    ['기호', '물음표', (p) => `<circle cx="12" cy="12" r="9.5" fill="${p.f}" stroke="${p.s}" stroke-width="1.4"/><path d="M9.6 9.6a2.5 2.5 0 114 2c-.9.6-1.6 1.1-1.6 2.2M12 16.8v.01" ${sw(p.s, 2)}/>`],
    ['기호', '반짝', (p) => `<path d="M11 3l1.9 5.6L18.5 10.5l-5.6 1.9L11 18l-1.9-5.6L3.5 10.5l5.6-1.9z" fill="${p.f}" stroke="${p.s}" stroke-width="1.3" stroke-linejoin="round"/><path d="M18.5 14.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="${p.s}"/>`],
    ['기호', '깃발', (p) => `<path d="M6 21V3.5" ${sw(p.s, 1.8)}/><path d="M6.5 4h11l-2.6 3.6L17.5 11H6.5z" fill="${p.f}" stroke="${p.s}" stroke-width="1.3" stroke-linejoin="round"/>`],
    ['날씨', '해', (p) => `<circle cx="12" cy="12" r="4.3" fill="${p.f}" stroke="${p.s}" stroke-width="1.3"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" ${sw(p.s, 1.6)}/>`],
    ['날씨', '구름', (p) => `<path d="${cloudD}" fill="${p.a}" stroke="${p.s}" stroke-width="1.4" stroke-linejoin="round"/><path d="M8.5 13.5a2 2 0 012-2" ${sw(p.f, 1.6)}/>`],
    ['날씨', '비', (p) => `<path d="M7 15h10a3.5 3.5 0 000-7 4.5 4.5 0 00-8.6-1.3A3.2 3.2 0 007 15z" fill="${p.a}" stroke="${p.s}" stroke-width="1.3" stroke-linejoin="round"/><path d="M8.5 17.5l-1 2.5M12.5 17.5l-1 2.5M16.5 17.5l-1 2.5" ${sw(p.s, 1.6)}/>`],
    ['날씨', '눈송이', (p) => `<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.3 3.8l2.7 1.8 2.7-1.8M9.3 20.2l2.7-1.8 2.7 1.8" ${sw(p.s, 1.6)}/><circle cx="12" cy="12" r="2.2" fill="${p.f}"/>`],
    ['날씨', '달', (p) => `<path d="M19.5 14.5A8 8 0 119.5 4.5a6.2 6.2 0 0010 10z" fill="${p.f}" stroke="${p.s}" stroke-width="1.4" stroke-linejoin="round"/><path d="M17 4l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z" fill="${p.s}"/>`],
    ['생활', '커피', (p) => `<path d="M5 9h11v6a5 5 0 01-5 5h-1a5 5 0 01-5-5z" fill="${p.f}" stroke="${p.s}" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 11h1.5a2 2 0 010 4H16M8.5 3.5c-.6.8.6 1.6 0 2.5M12 3.5c-.6.8.6 1.6 0 2.5" ${sw(p.s, 1.4)}/>`],
    ['생활', '책', (p) => `<path d="M3.5 5.5h6a2.5 2.5 0 012.5 2.5v11.5a2 2 0 00-2-2H3.5zM20.5 5.5h-6A2.5 2.5 0 0012 8v11.5a2 2 0 012-2h6.5z" fill="${p.f}" stroke="${p.s}" stroke-width="1.4" stroke-linejoin="round"/>`],
    ['생활', '연필', (p) => `<path d="M4 20l1-4.2L15.6 5.2l3.2 3.2L8.2 19z" fill="${p.f}" stroke="${p.s}" stroke-width="1.4" stroke-linejoin="round"/><path d="M13.6 7.2l3.2 3.2M4 20l4.2-1" ${sw(p.s, 1.4)}/>`],
    ['생활', '선물', (p) => `<rect x="4" y="10" width="16" height="10" rx="1.5" fill="${p.f}" stroke="${p.s}" stroke-width="1.4"/><rect x="3" y="7" width="18" height="3.5" rx="1" fill="${p.a}" stroke="${p.s}" stroke-width="1.4"/><path d="M12 7v13M12 7c-1.5-3-5-3-4.5-.8.3 1 2.5.8 4.5.8zM12 7c1.5-3 5-3 4.5-.8-.3 1-2.5.8-4.5.8z" ${sw(p.s, 1.4)}/>`],
    ['생활', '시계', (p) => `<circle cx="12" cy="12" r="9" fill="${p.a}" stroke="${p.s}" stroke-width="1.5"/><path d="M12 7v5l3.2 2" ${sw(p.s, 1.8)}/><circle cx="12" cy="12" r="1" fill="${p.f}"/>`],
    ['생활', '집', (p) => `<path d="M3.5 11L12 3.8l8.5 7.2V20h-17z" fill="${p.f}" stroke="${p.s}" stroke-width="1.4" stroke-linejoin="round"/><rect x="9.8" y="13.5" width="4.4" height="6.5" rx=".8" fill="${p.a}" stroke="${p.s}" stroke-width="1.2"/>`],
    ['생활', '종', (p) => `<path d="M6 16.5V11a6 6 0 0112 0v5.5l1.6 2H4.4z" fill="${p.f}" stroke="${p.s}" stroke-width="1.4" stroke-linejoin="round"/><path d="M10 20.5a2 2 0 004 0M12 3v2" ${sw(p.s, 1.4)}/>`],
    ['생활', '음표', (p) => `<path d="M9 18V6.5l10-2.2V16" ${sw(p.s, 1.6)}/><ellipse cx="6.8" cy="18" rx="2.6" ry="2.1" fill="${p.f}" stroke="${p.s}" stroke-width="1.3"/><ellipse cx="16.8" cy="16" rx="2.6" ry="2.1" fill="${p.f}" stroke="${p.s}" stroke-width="1.3"/>`],
  ];
  const STICKER_CATS = ['표정', '기호', '날씨', '생활'];
  const STICKERS = [];
  SHAPES.forEach(([cat, name, draw]) => PALETTES.forEach((p) => STICKERS.push({ cat, name: `${name}(${p.n})`, svg: draw(p) })));
  function drawDialog() {
    const COLORS = ['#2B2620', '#2F5D50', '#B5562F', '#C9A227', '#5B86A6', '#C26A86', '#FFFFFF'];
    return modal({
      title: '그리기', wide: true,
      body: `<div class="draw-tools">
          ${COLORS.map((c, i) => `<button type="button" class="swatch" data-c="${c}" aria-label="색 ${c}" aria-pressed="${i === 0}" style="background:${c}"></button>`).join('')}
          <span class="sep" style="width:1px;height:24px;background:var(--line);margin:0 4px"></span>
          <div class="seg" role="group" aria-label="도구"><button type="button" data-tool="pen" aria-pressed="true">펜</button><button type="button" data-tool="hl" aria-pressed="false">형광펜</button><button type="button" data-tool="eraser" aria-pressed="false">지우개</button></div>
          <div class="seg" role="group" aria-label="굵기"><button type="button" data-w="2" aria-pressed="false">가늘게</button><button type="button" data-w="4" aria-pressed="true">보통</button><button type="button" data-w="9" aria-pressed="false">굵게</button></div>
          <button type="button" class="btn small" data-clear>모두 지우기</button></div>
        <div class="draw-wrap"><canvas width="1200" height="675"></canvas></div>`,
      buttons: [{ label: '취소', value: null }, { label: '글에 넣기', kind: 'primary', value: (root) => (root._dirty ? trimCanvas($('canvas', root)) : null) }],
      onOpen: (root) => {
        const cv = $('canvas', root); const g = cv.getContext('2d');
        let color = COLORS[0]; let tool = 'pen'; let w = 4; let drawing = false; let last = null;
        const pressed = (sel, btn) => $$(sel, root).forEach((b) => b.setAttribute('aria-pressed', b === btn));
        $$('[data-c]', root).forEach((b) => { b.onclick = () => { color = b.dataset.c; pressed('[data-c]', b); if (tool === 'eraser') { tool = 'pen'; pressed('[data-tool]', $('[data-tool=pen]', root)); } }; });
        $$('[data-tool]', root).forEach((b) => { b.onclick = () => { tool = b.dataset.tool; pressed('[data-tool]', b); }; });
        $$('[data-w]', root).forEach((b) => { b.onclick = () => { w = +b.dataset.w; pressed('[data-w]', b); }; });
        $('[data-clear]', root).onclick = () => { g.clearRect(0, 0, cv.width, cv.height); root._dirty = false; };
        const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * (cv.width / r.width), y: (e.clientY - r.top) * (cv.height / r.height), p: e.pressure || 0.5 }; };
        cv.addEventListener('pointerdown', (e) => { drawing = true; last = pt(e); cv.setPointerCapture(e.pointerId); root._dirty = true; stroke(last, last); });
        cv.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pt(e); stroke(last, p); last = p; });
        const end = () => { drawing = false; };
        cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
        function stroke(a, b) {
          g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
          const scale = cv.width / cv.getBoundingClientRect().width;
          if (tool === 'eraser') { g.globalCompositeOperation = 'destination-out'; g.lineWidth = w * 4 * scale; g.strokeStyle = '#000'; }
          else if (tool === 'hl') { g.globalAlpha = 0.35; g.strokeStyle = color; g.lineWidth = w * 4 * scale; }
          else { g.strokeStyle = color; g.lineWidth = w * scale * (b.p > 0 && b.p !== 0.5 ? 0.5 + b.p : 1); }
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x + 0.01, b.y); g.stroke(); g.restore();
        }
      },
    });
  }
  function trimCanvas(cv) {
    const g = cv.getContext('2d'); const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let x0 = cv.width; let y0 = cv.height; let x1 = 0; let y1 = 0;
    for (let y = 0; y < cv.height; y += 2) for (let x = 0; x < cv.width; x += 2) if (d[(y * cv.width + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < x0) return null;
    const m = 16; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(cv.width, x1 + m); y1 = Math.min(cv.height, y1 + m);
    const o = document.createElement('canvas'); o.width = x1 - x0; o.height = y1 - y0;
    o.getContext('2d').drawImage(cv, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return o.toDataURL('image/png');
  }
  function stickerSrc(s) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48">${s.svg}</svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  const CHARS = {
    '기호': '※★☆○●◎◇◆□■△▲▽▼♡♥♤♠♧♣☎☏✉✂✈☀☁☂☃☄♨⚘✿❀❁✾❖✦✧¶§†‡'.split(''),
    '표시': '☐☑☒✓✔✕✖✗✘❤❥❣☺☻☹☼☽☾♩♪♫♬♭♯♀♂⚑⚐☯☮'.split(''),
    '도형': '■□▢▣▤▥▦▧▨▩▪▫▲△▴▵▶▷▸▹►▻▼▽▾▿◀◁◂◃◄◅◆◇◈◉◊○◌◍◎●◐◑◒◓◔◕◘◙◦◯'.split(''),
    '화살표': '→←↑↓↔↕↖↗↘↙⇒⇐⇑⇓⇔⇕⇄⇆⇅↺↻↩↪➔➜➝➞➟➠➡➤➥➦☞☜☝☟'.split(''),
    '숫자': '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳❶❷❸❹❺❻❼❽❾❿ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅰⅱⅲⅳⅴⅵⅶⅷⅸⅹ½⅓⅔¼¾²³'.split(''),
    '한글': '㉠㉡㉢㉣㉤㉥㉦㉧㉨㉩㉪㉫㉬㉭㉮㉯㉰㉱㉲㉳㉴㉵㉶㉷㉸㉹㉺㉻㈀㈁㈂㈃㈄㈅㈆㈇㈈㈉㈊㈋㈌㈍㈎㈏㈐㈑㈒㈓㈔㈕㈖㈗㈘㈙㈚㈛'.split(''),
    '단위·수학': '±×÷≠≤≥≒≡≈∞∴∵√∑∫∂∇∈∋⊂⊃∪∩∧∨¬℃℉°′″‰㎎㎏㎜㎝㎞㎡㎥㎖ℓ㎾₩$€£¥¢'.split(''),
    '괄호·문장': '「」『』【】〈〉《》（）［］｛｝〔〕“”‘’…·‥〃々〆〒«»—–'.split(''),
  };

  // 글쓰기 배경 크기 3단계 (작게/보통/크게)
  const BG_SIZES = { s: { lh: 28, grid: 16, cell: 24 }, m: { lh: 34, grid: 22, cell: 28 }, l: { lh: 42, grid: 30, cell: 34 } };
  function paperVars(p) { const z = BG_SIZES[p.bgSize] || BG_SIZES.m; return `--lh:${z.lh}px;--grid:${z.grid}px;--cell:${z.cell}px`; }
  // 줄 배경은 문단마다 그 문단의 줄간격(1lh)에 맞춰 그립니다
  const BG_CSS = `.bg-grid{background-image:linear-gradient(#E2D9C9 1px,transparent 1px),linear-gradient(90deg,#E2D9C9 1px,transparent 1px);background-size:var(--grid) var(--grid)}
.content p,.content h1,.content h2,.content h3{line-height:var(--lh)}
.bg-line .content p,.bg-line .content h1,.bg-line .content h2,.bg-line .content h3{background-image:linear-gradient(to bottom,transparent calc(1lh - 1px),#D9CFBE calc(1lh - 1px));background-size:100% 1lh}
.bg-line .content td p,.bg-line .content th p{background-image:none}
.bg-manuscript .content{font-size:calc(var(--cell) - 8px);letter-spacing:8px;padding-left:4px;background-image:linear-gradient(90deg,#E3B9A9 1px,transparent 1px),linear-gradient(to bottom,#E3B9A9 1px,transparent 1px var(--cell),#E3B9A9 var(--cell),transparent calc(var(--cell) + 1px));background-size:var(--cell) calc(var(--cell) + 8px),100% calc(var(--cell) + 8px);background-position:0 4px}
.bg-manuscript .content p,.bg-manuscript .content h1,.bg-manuscript .content h2,.bg-manuscript .content h3{line-height:calc(var(--cell) + 8px)!important}
.content ul[data-type="taskList"],.content ul[data-type="radioList"]{list-style:none;padding-left:2px;margin:0}
.content ul[data-type="taskList"]>li,.content ul[data-type="radioList"]>li{display:flex;align-items:flex-start;gap:8px}
.content ul[data-type="taskList"]>li>label,.content ul[data-type="radioList"]>li>label{flex:none;display:flex;align-items:center;height:var(--lh)}
.content ul[data-type="taskList"]>li>div,.content ul[data-type="radioList"]>li>div{flex:1;min-width:0}
.content ul[data-type="taskList"]>li>label input,.content ul[data-type="radioList"]>li>label input{width:18px;height:18px;margin:0;accent-color:#2F5D50}
.content ul[data-type="taskList"]>li[data-checked="true"]>div{color:#8A7F70;text-decoration:line-through}
.content img.sticker{width:48px;height:auto;vertical-align:middle}`;

  document.head.insertAdjacentHTML('beforeend', `<style id="bg-css">${BG_CSS}</style>`);

  window.UI = { drawDialog, esc, $, $$, toast, modal, confirm, ask, chooseMenu, fmtLong, fmtShort, fmtTime, fmtStamp, excerpt, firstImage, download, mobileBar, HANDLE, PLUS, PEN, BACK, FONTS, fontCss, fontName, loadFonts, loadPostFonts, postFonts, fontUrl, loadFontPreviews, STICKERS, STICKER_CATS, stickerSrc, CHARS, BG_SIZES, paperVars, BG_CSS };
})();
