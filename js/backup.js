/* 백업(.zip = 읽기용 HTML + 복원용 JSON + 그림)과 문서 내보내기(PDF, DOCX) */
(function () {
  const { esc, $ } = UI;
  const enc = new TextEncoder();

  function dataUrlBytes(url) {
    const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(url); if (!m) return null;
    const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i) & 255;
    return { mime: m[1], bytes: m[2] ? u8 : enc.encode(bin) };
  }
  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
  function bytesToDataUrl(bytes, mime) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return `data:${mime};base64,${btoa(s)}`; }

  // 글 안의 사진(data URL)을 images/ 파일로 꺼냅니다. 스티커(svg)는 그대로 둡니다.
  function extractImages(posts) {
    const files = []; const seen = new Map();
    const out = posts.map((p) => Object.assign({}, p, {
      html: (p.html || '').replace(/src="(data:image\/(png|jpeg|gif|webp);base64,[^"]+)"/g, (all, url) => {
        if (!seen.has(url)) { const d = dataUrlBytes(url); const name = `images/img-${seen.size + 1}.${EXT[d.mime] || 'bin'}`; seen.set(url, name); files.push({ name, data: d.bytes }); }
        return `src="${seen.get(url)}"`;
      }),
    }));
    return { posts: out, files };
  }

  const READ_CSS = `body{margin:0;background:#F4EFE6;color:#2B2620;font-family:'Noto Sans KR',sans-serif}main{max-width:860px;margin:0 auto;padding:32px 16px 64px}
h1.app{font-family:'Gowun Batang',serif;font-size:32px;margin:0 0 4px}.sub{color:#6B6052;font-size:13px;margin-bottom:24px}nav a{color:#2F5D50;margin-right:12px}
h2.menu{font-family:'Gowun Batang',serif;font-size:26px;margin:40px 0 12px;border-bottom:1px solid #DDD3C2;padding-bottom:6px}
article{background-color:#FBF8F2;border-radius:6px;box-shadow:0 1px 2px rgba(60,45,20,.1);padding:36px 44px;margin:0 0 20px}
article h3{font-size:26px;margin:0 0 4px}.when{color:#6B6052;font-size:13px;margin-bottom:10px;font-family:'Noto Sans KR',sans-serif}
.content{font-size:18px}.content p,.content div{margin:0}.content img{max-width:100%;height:auto}.content img.sticker{vertical-align:middle}
.content table{border-collapse:collapse;width:100%}.content td,.content th{border:1px solid #CFC4B0;padding:4px 10px}.content a{color:#2F5D50}
${UI.BG_CSS}
.memos{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}.memo{border:1px solid #E3DACB;border-radius:10px;padding:14px 16px;font-size:15px;line-height:1.6}.memo .t{white-space:pre-wrap;word-break:break-word}.memo .t::first-line{font-weight:700}
@media print{body{background:#fff}article{box-shadow:none;break-inside:avoid-page}}`;

  function postArticle(p) {
    return `<article class="bg-${p.bg}" style="font-family:${esc(UI.fontCss(p.font))};${UI.paperVars(p)}"><h3>${esc(p.title || '제목 없음')}</h3><div class="when">${UI.fmtLong(p.createdAt)}</div><div class="content">${p.html}</div></article>`;
  }
  function readableHtml(menus, posts, title) {
    const memoList = posts.filter((p) => p.menuId === Store.MEMO).sort((a, b) => (b.pinned - a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<link rel="stylesheet" href="${esc(UI.fontUrl(UI.postFonts(posts)))}"><style>${READ_CSS}</style></head><body><main>
<h1 class="app">정보, 창조 그리고 실천</h1><div class="sub">${esc(title)} · ${UI.fmtLong(new Date().toISOString())} ${UI.fmtTime(new Date().toISOString())}</div>
<nav>${menus.map((m, i) => `<a href="#m${i}">${esc(m.name)}</a>`).join('')}${memoList.length ? '<a href="#memo">메모장</a>' : ''}</nav>
${menus.map((m, i) => { const list = posts.filter((p) => p.menuId === m.id).sort((a, b) => a.order - b.order); return `<h2 class="menu" id="m${i}">${esc(m.name)}</h2>${list.map(postArticle).join('') || '<p class="sub">글이 없어요.</p>'}`; }).join('')}
${memoList.length ? `<h2 class="menu" id="memo">메모장</h2><div class="memos">${memoList.map((p) => `<div class="memo" style="background:${(Memo.COLORS[p.color] || Memo.COLORS.paper)[1]}">${p.pinned ? '📌 ' : ''}${p.starred ? '★ ' : ''}<div class="t">${esc(p.text || '')}</div><div class="when">${UI.fmtLong(p.updatedAt)}</div></div>`).join('')}</div>` : ''}
</main></body></html>`;
  }

  async function makeBackup() {
    const s = Store.state;
    const live = s.posts.filter((p) => !p.deletedAt);
    const { posts, files } = extractImages(s.posts);
    const menus = Store.menus();
    const data = { app: '정보, 창조 그리고 실천', format: 'ict-notes-backup', version: 2, createdAt: new Date().toISOString(), menus: s.menus, posts, categories: s.categories || [], quotes: s.quotes || [], settings: { backupReminder: s.settings.backupReminder } };
    const readable = readableHtml(menus, posts.filter((p) => !p.deletedAt), '전체 백업');
    const guide = '정보, 창조 그리고 실천 — 백업 파일\r\n\r\n- 읽기용.html : 브라우저(크롬, 엣지, 사파리)로 열면 모든 글을 볼 수 있어요.\r\n- data.json : 앱의 설정 > 백업에서 복원으로 다시 불러오는 파일이에요.\r\n- images 폴더 : 글에 넣은 사진과 손그림 원본이에요.\r\n';
    const zip = Zip.create([{ name: '읽기용.html', data: readable }, { name: 'data.json', data: JSON.stringify(data) }, { name: '안내.txt', data: guide }, ...files]);
    UI.download(zip, `ict-backup-${UI.fmtStamp()}.zip`);
    s.settings.lastBackupAt = new Date().toISOString(); await Store.save(true);
    UI.toast(`백업 파일을 만들었어요. (글 ${live.length}개)`);
  }

  async function restoreFrom(file) {
    let data; const buf = await file.arrayBuffer();
    try {
      if (/\.json$/i.test(file.name)) data = JSON.parse(new TextDecoder().decode(buf));
      else {
        const entries = await Zip.read(buf);
        if (!entries['data.json']) throw new Error('백업 파일 안에 data.json이 없어요.');
        data = JSON.parse(new TextDecoder().decode(entries['data.json']));
        data.posts.forEach((p) => {
          p.html = (p.html || '').replace(/src="(images\/[^"]+)"/g, (all, name) => {
            const b = entries[name]; if (!b) return all;
            const ext = name.split('.').pop(); const mime = Object.keys(EXT).find((k) => EXT[k] === ext) || 'application/octet-stream';
            return `src="${bytesToDataUrl(b, mime)}"`;
          });
        });
      }
      if (!data || !Array.isArray(data.menus) || !Array.isArray(data.posts)) throw new Error('이 앱의 백업 파일이 아니에요.');
    } catch (e) { UI.modal({ title: '복원하지 못했어요', text: e.message }); return false; }
    const n = data.posts.filter((p) => !p.deletedAt).length;
    const ok = await UI.confirm('백업에서 복원할까요?', `메뉴 ${data.menus.length}개, 글 ${n}개를 불러와요. 지금 기기에 있는 글은 모두 백업 내용으로 바뀌어요.`, '복원하기', true);
    if (!ok) return false;
    const keep = Store.state.settings;
    await Store.replaceAll({ version: data.version || 1, menus: data.menus, posts: data.posts, categories: data.categories || [], quotes: data.quotes || [], settings: Object.assign({}, keep, data.settings || {}, { pinHash: keep.pinHash, lastBackupAt: keep.lastBackupAt }) });
    UI.toast('복원했어요.'); return true;
  }

  // ---- 문서로 내보내기 ----
  async function exportFlow(selectedIds) {
    const menus = Store.menus();
    const r = await UI.modal({
      title: '문서로 내보내기',
      body: `<form>
        <div class="field">범위<select name="scope">
          ${selectedIds && selectedIds.length ? `<option value="sel">선택한 글 ${selectedIds.length}개</option>` : ''}
          <option value="all">모든 글</option>${menus.map((m) => `<option value="m:${m.id}">${esc(m.name)} 전체</option>`).join('')}</select></div>
        <div class="field">형식<div class="choice-list" style="margin:0">
          <label><input type="radio" class="chk" name="fmt" value="pdf" checked>PDF <small style="color:var(--muted)">인쇄 창에서 「PDF로 저장」을 고르세요</small></label>
          <label><input type="radio" class="chk" name="fmt" value="docx">DOCX (워드)</label></div></div>
        <label class="inline"><input type="checkbox" class="chk" name="bg" checked>글쓰기 배경(줄·모눈·원고지)도 넣기 (PDF)</label></form>`,
      buttons: [{ label: '취소', value: null }, { label: '내보내기', kind: 'primary', value: (root) => ({ scope: $('[name=scope]', root).value, fmt: $('[name=fmt]:checked', root).value, bg: $('[name=bg]', root).checked }) }],
    });
    if (!r) return;
    let posts;
    if (r.scope === 'sel') posts = selectedIds.map(Store.post).filter(Boolean);
    else if (r.scope === 'all') posts = menus.flatMap((m) => Store.postsOf(m.id));
    else posts = Store.postsOf(r.scope.slice(2));
    if (!posts.length) { UI.toast('내보낼 글이 없어요.'); return; }
    const name = r.scope.startsWith('m:') ? Store.menu(r.scope.slice(2)).name : r.scope === 'sel' ? '선택한 글' : '모든 글';
    if (r.fmt === 'pdf') printPosts(posts, r.bg); else exportDocx(posts, name);
  }

  async function printPosts(posts, withBg) {
    const root = $('#printRoot');
    UI.loadPostFonts(posts);
    root.innerHTML = posts.map((p) => `<section class="print-post ${withBg ? 'bg-' + p.bg : ''}" style="font-family:${esc(UI.fontCss(p.font))};${UI.paperVars(p)}"><h1>${esc(p.title || '제목 없음')}</h1><div class="when">${UI.fmtLong(p.createdAt)}</div><div class="content">${p.html}</div></section>`).join('');
    await Promise.all(Array.from(root.querySelectorAll('img')).map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const clear = () => { root.innerHTML = ''; window.removeEventListener('afterprint', clear); };
    window.addEventListener('afterprint', clear);
    window.print();
  }

  // ---- DOCX (워드, 한글, 구글 문서, 리브레오피스에서 열림) ----
  function loadDocxLib() {
    if (window.docx) return Promise.resolve(window.docx);
    return new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'js/vendor/docx.iife.js'; sc.onload = () => res(window.docx); sc.onerror = () => rej(new Error('워드 변환 도구를 불러오지 못했어요.')); document.head.appendChild(sc); });
  }
  function hex(c) {
    if (!c) return null; if (c[0] === '#') return c.slice(1, 7).toUpperCase();
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c); if (!m || m[4] === '0') return null;
    return [m[1], m[2], m[3]].map((n) => (+n).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  function wordFont(f) {
    const k = (UI.FONTS.find((x) => f && f.includes(x[0])) || [])[2];
    return k === '명조' ? 'Batang' : k ? 'Malgun Gothic' : null;
  }
  async function imageInfo(src) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const w = img.naturalWidth || 96; const h = img.naturalHeight || 96;
    const d = dataUrlBytes(src);
    if (d && (d.mime === 'image/png' || d.mime === 'image/jpeg' || d.mime === 'image/gif')) return { data: d.bytes, type: d.mime === 'image/jpeg' ? 'jpg' : d.mime.split('/')[1], w, h };
    const c = document.createElement('canvas'); const k = w < 200 ? 2 : 1; c.width = w * k; c.height = h * k;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { data: dataUrlBytes(c.toDataURL('image/png')).bytes, type: 'png', w, h };
  }

  async function exportDocx(posts, name) {
    UI.toast('워드 파일을 만드는 중이에요…');
    let D; try { D = await loadDocxLib(); } catch (e) { UI.modal({ title: '내보내지 못했어요', text: e.message }); return; }
    const PAGE_PX = 600; const cache = new Map();
    const host = document.createElement('div');
    for (const p of posts) { host.innerHTML = p.html || ''; for (const im of host.querySelectorAll('img')) if (!cache.has(im.src)) { try { cache.set(im.src, await imageInfo(im.src)); } catch (e) { cache.set(im.src, null); } } }

    function runsOf(node, fmt, out) {
      if (node.nodeType === 3) { const t = node.nodeValue.replace(/\s+/g, ' '); if (t) out.push(new D.TextRun(Object.assign({ text: t }, fmt))); return out; }
      if (node.nodeType !== 1) return out;
      const tag = node.tagName; const st = node.style || {}; const f = Object.assign({}, fmt);
      if (tag === 'BR') { out.push(new D.TextRun({ text: '', break: 1 })); return out; }
      if (tag === 'IMG') {
        const info = cache.get(node.src); if (!info) return out;
        const wa = node.getAttribute('width') || node.style.width || '';
        const pct = /([\d.]+)%/.exec(wa); const px = /^\s*([\d.]+)(px)?\s*$/.exec(wa);
        const w = Math.min(PAGE_PX, pct ? PAGE_PX * parseFloat(pct[1]) / 100 : px ? parseFloat(px[1]) * (PAGE_PX / 680) : node.classList.contains('sticker') ? 36 : Math.min(info.w, PAGE_PX));
        out.push(new D.ImageRun({ type: info.type, data: info.data, transformation: { width: Math.round(w), height: Math.round(w * info.h / info.w) } }));
        return out;
      }
      if (tag === 'B' || tag === 'STRONG' || st.fontWeight === 'bold' || +st.fontWeight >= 600) f.bold = true;
      if (tag === 'I' || tag === 'EM' || st.fontStyle === 'italic') f.italics = true;
      if (tag === 'U' || (st.textDecoration || '').includes('underline') || (st.textDecorationLine || '').includes('underline')) f.underline = {};
      if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL' || (st.textDecoration || '').includes('line-through') || (st.textDecorationLine || '').includes('line-through')) f.strike = true;
      const col = hex(st.color || node.getAttribute('color')); if (col) f.color = col;
      const bg = hex(st.backgroundColor); if (bg) f.shading = { type: D.ShadingType.CLEAR, color: 'auto', fill: bg };
      const ff = wordFont(st.fontFamily || node.getAttribute('face')); if (ff) f.font = ff;
      const fs = /([\d.]+)px/.exec(st.fontSize || ''); if (fs) f.size = Math.round(parseFloat(fs[1]) * 1.5);
      if (tag === 'A' && node.getAttribute('href')) {
        const kids = []; node.childNodes.forEach((c) => runsOf(c, Object.assign({}, f, { style: 'Hyperlink' }), kids));
        out.push(new D.ExternalHyperlink({ link: node.href, children: kids })); return out;
      }
      node.childNodes.forEach((c) => runsOf(c, f, out));
      return out;
    }
    const BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|HR|BLOCKQUOTE|FIGURE|PRE)$/;
    const ALIGN = { center: 'CENTER', right: 'RIGHT', justify: 'JUSTIFIED' };
    function para(runs, el, extra) {
      const a = el && ALIGN[(el.style || {}).textAlign];
      const lhv = parseFloat((el && el.style && el.style.lineHeight) || ''); const line = lhv > 0 && lhv < 6 ? Math.round(240 * lhv * 1.15) : 380;
      return new D.Paragraph(Object.assign({ children: runs.length ? runs : [new D.TextRun('')], spacing: { line, after: 60 }, alignment: a ? D.AlignmentType[a] : undefined }, extra || {}));
    }
    function blocks(container, fmt, out) {
      let inline = [];
      const flush = () => { if (inline.length) { const runs = []; inline.forEach((n) => runsOf(n, fmt, runs)); if (runs.length) out.push(para(runs, container)); inline = []; } };
      container.childNodes.forEach((n) => {
        if (n.nodeType !== 1 || !BLOCK.test(n.tagName)) { inline.push(n); return; }
        flush();
        const tag = n.tagName;
        if (tag === 'HR') out.push(new D.Paragraph({ children: [], border: { bottom: { color: 'B9AE98', space: 1, style: D.BorderStyle.SINGLE, size: 6 } } }));
        else if (tag === 'UL' || tag === 'OL') {
          const kind = n.getAttribute('data-type');
          Array.from(n.children).forEach((li, i) => {
            const src = li.querySelector(':scope > div') || li; const runs = runsOf(src, fmt, []);
            const on = li.getAttribute('data-checked') === 'true';
            if (kind === 'taskList') runs.unshift(new D.TextRun(Object.assign({}, fmt, { text: on ? '☑ ' : '☐ ' })));
            else if (kind === 'radioList') runs.unshift(new D.TextRun(Object.assign({}, fmt, { text: on ? '◉ ' : '○ ' })));
            else if (tag === 'OL') runs.unshift(new D.TextRun(`${i + 1}. `));
            out.push(para(runs, li.querySelector('p') || li, kind ? { indent: { left: 240 } } : tag === 'UL' ? { bullet: { level: 0 } } : { indent: { left: 360 } }));
          });
        }
        else if (tag === 'TABLE') {
          const rows = Array.from(n.rows).map((tr) => new D.TableRow({ children: Array.from(tr.cells).map((td) => new D.TableCell({ children: (() => { const o = []; blocks(td, Object.assign({}, fmt, td.tagName === 'TH' ? { bold: true } : {}), o); return o.length ? o : [new D.Paragraph('')]; })() })) }));
          if (rows.length) out.push(new D.Table({ rows, width: { size: 100, type: D.WidthType.PERCENTAGE } }));
          out.push(new D.Paragraph(''));
        } else if (Array.from(n.children).some((c) => BLOCK.test(c.tagName))) blocks(n, fmt, out);
        else { const runs = runsOf(n, fmt, []); out.push(para(runs, n, /^H[1-3]$/.test(tag) ? { heading: D.HeadingLevel['HEADING_' + tag[1]] } : tag === 'BLOCKQUOTE' ? { indent: { left: 480 } } : {})); }
      });
      flush();
      return out;
    }
    const children = [];
    posts.forEach((p, i) => {
      host.innerHTML = p.html || '';
      const font = wordFont(p.font) || 'Malgun Gothic';
      children.push(new D.Paragraph({ pageBreakBefore: i > 0, spacing: { after: 60 }, children: [new D.TextRun({ text: p.title || '제목 없음', bold: true, size: 36, font: 'Batang' })] }));
      children.push(new D.Paragraph({ spacing: { after: 240 }, children: [new D.TextRun({ text: UI.fmtLong(p.createdAt), color: '6B6052', size: 20 })] }));
      blocks(host, { font, size: 24 }, children);
    });
    const doc = new D.Document({ creator: '정보, 창조 그리고 실천', title: name, styles: { default: { document: { run: { font: 'Malgun Gothic', size: 24 } } } }, sections: [{ properties: { page: { margin: { top: 1300, bottom: 1300, left: 1200, right: 1200 } } }, children }] });
    const blob = await D.Packer.toBlob(doc);
    UI.download(blob, `ict-${UI.fmtStamp()}.docx`);
    UI.toast('워드(DOCX) 파일을 만들었어요.');
  }

  window.Backup = { makeBackup, restoreFrom, exportFlow, readableHtml, extractImages };
})();
