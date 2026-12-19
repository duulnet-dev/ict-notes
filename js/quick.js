/* 빠른 기록 창 (Ctrl+Alt+J): 적고 Ctrl+Enter 하면 고른 곳에 담고 창이 숨습니다 */
(function () {
  const $ = (s) => document.querySelector(s);
  const body = $('#qBody'), target = $('#qTarget');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let toastTimer;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1800); }

  function fillTargets() {
    const keep = target.value || localStorage.getItem('ict-quick-target') || Store.INBOX;
    target.innerHTML = `<option value="${Store.MEMO}">메모장</option>` + Store.menus().map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
    target.value = [...target.options].some((o) => o.value === keep) ? keep : Store.MEMO;
  }
  target.onchange = () => localStorage.setItem('ict-quick-target', target.value);

  const hide = () => Desk.invoke('hide_me');
  function reset() { body.innerHTML = ''; }
  function focusBody() { body.focus(); const r = document.createRange(); r.selectNodeContents(body); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }

  // 그림: 너무 크면 줄여서 글 안에 넣습니다
  function imageToDataUrl(file) {
    return new Promise((resolve) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 1600; const k = Math.min(1, max / Math.max(img.width, img.height));
          if (k === 1 && file.size < 600000) return resolve(fr.result);
          const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.86));
        };
        img.onerror = () => resolve(fr.result);
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  async function insertImage(file) { const url = await imageToDataUrl(file); body.focus(); document.execCommand('insertHTML', false, `<img src="${url}" alt="">`); }

  body.addEventListener('paste', async (e) => {
    const files = [...(e.clipboardData ? e.clipboardData.files : [])].filter((f) => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); for (const f of files) await insertImage(f); }
  });
  body.addEventListener('drop', async (e) => {
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); for (const f of files) await insertImage(f); }
  });
  $('#qFile').onchange = async (e) => { for (const f of e.target.files) await insertImage(f); e.target.value = ''; };

  document.querySelector('.q-tools').addEventListener('mousedown', (e) => { if (e.target.closest('[data-cmd]')) e.preventDefault(); });
  document.querySelector('.q-tools').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cmd]'); if (!b) return;
    const cmd = b.dataset.cmd; body.focus();
    if (cmd === 'hilite') document.execCommand('hiliteColor', false, '#FFF1A8');
    else if (cmd === 'link') {
      const sel = getSelection().toString().trim();
      const url = /^https?:\/\//.test(sel) ? sel : (prompt('링크 주소', 'https://') || '').trim();
      if (/^https?:\/\/\S+$/.test(url)) { if (sel) document.execCommand('createLink', false, url); else document.execCommand('insertHTML', false, `<a href="${esc(url)}">${esc(url)}</a>&nbsp;`); }
    } else if (cmd === 'table') {
      const row = '<tr><td><br></td><td><br></td><td><br></td></tr>';
      document.execCommand('insertHTML', false, `<table><tbody>${row}${row}${row}</tbody></table><p><br></p>`);
    } else if (cmd === 'image') $('#qFile').click();
    else document.execCommand(cmd);
  });
  // 링크를 누르면 브라우저로 (편집 중에는 Ctrl+클릭)
  body.addEventListener('click', (e) => { const a = e.target.closest('a[href]'); if (a && (e.ctrlKey || e.metaKey)) { e.preventDefault(); Desk.openUrl(a.href); } });

  async function save() {
    const html = body.innerHTML.trim();
    const text = body.innerText.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    const rich = /<(img|table)\b/i.test(html);
    if (!text && !rich) { toast('적은 내용이 없어요.'); return; }
    const to = target.value;
    if (to === Store.MEMO) Store.newMemo(text || '(그림)', rich ? { html } : null);
    else {
      const p = Store.newPost(to);
      Store.updatePost(p.id, { title: (text.split('\n').find((l) => l.trim()) || '빠른 기록').trim().slice(0, 60), html: /<p\b/i.test(html) ? html : `<p>${html}</p>`, font: 'Noto Sans KR' });
    }
    await Store.save(true);
    const name = to === Store.MEMO ? '메모장' : (Store.menu(to) || {}).name;
    reset(); toast(`「${name}」에 담았어요.`);
    setTimeout(hide, 450);
  }
  $('#qSave').onclick = save;
  $('#qClose').onclick = hide;
  $('#qOpen').onclick = () => { Desk.invoke('open_main', { hash: target.value === Store.MEMO ? '#/memo' : '#/menu/' + target.value }); hide(); };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); }
    else if (e.key === 'Escape') { e.preventDefault(); hide(); }
  });

  Store.load().then(() => {
    fillTargets();
    Store.onChange((info) => { if (info && info.external) fillTargets(); });
    Desk.listen('quick-show', () => { fillTargets(); setTimeout(focusBody, 30); });
    focusBody();
  });
})();
