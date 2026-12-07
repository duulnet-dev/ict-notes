/* 비밀번호(숫자 4자리) 잠금 */
(function () {
  const SALT = 'ict-notes::';
  async function hash(pin) {
    const data = new TextEncoder().encode(SALT + pin);
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 5381; for (const b of data) h = ((h << 5) + h + b) >>> 0; return 'djb-' + h.toString(16);
  }

  // mode: 'unlock' | 'set' ; resolve(pin or true)
  function pinScreen({ title, sub, mode, check, cancellable }) {
    return new Promise((resolve) => {
      const root = UI.$('#lock');
      let pin = '';
      root.innerHTML = `<div class="lock-card">
        <h1>${UI.esc(title)}</h1><p id="pinSub">${UI.esc(sub)}</p>
        <div class="pin-dots" aria-hidden="true">${'<i></i>'.repeat(4)}</div>
        <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}
          <button type="button" data-x="cancel" ${cancellable ? '' : 'style="visibility:hidden"'}>${cancellable ? '<span style="font-size:15px">취소</span>' : ''}</button>
          <button type="button" data-n="0">0</button>
          <button type="button" data-x="del" aria-label="지우기"><svg viewBox="0 0 24 24"><path d="M20 6H9l-5 6 5 6h11zM12 10l4 4M16 10l-4 4"/></svg></button></div></div>`;
      root.hidden = false;
      const dots = UI.$$('.pin-dots i', root);
      const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < pin.length));
      async function push(n) {
        if (pin.length >= 4) return;
        pin += n; paint();
        if (pin.length === 4) {
          const ok = check ? await check(pin) : true;
          if (ok) { finish(pin); } else {
            const card = UI.$('.lock-card', root); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
            UI.$('#pinSub', root).textContent = '비밀번호가 맞지 않아요. 다시 눌러 주세요.';
            setTimeout(() => { pin = ''; paint(); }, 250);
          }
        }
      }
      function finish(v) { document.removeEventListener('keydown', onKey); root.hidden = true; root.innerHTML = ''; resolve(v); }
      function onKey(e) {
        if (/^[0-9]$/.test(e.key)) push(e.key);
        else if (e.key === 'Backspace') { pin = pin.slice(0, -1); paint(); }
        else if (e.key === 'Escape' && cancellable) finish(null);
      }
      root.onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.n) push(b.dataset.n);
        else if (b.dataset.x === 'del') { pin = pin.slice(0, -1); paint(); }
        else if (b.dataset.x === 'cancel' && cancellable) finish(null);
      };
      document.addEventListener('keydown', onKey);
    });
  }

  async function unlock() {
    const h = Store.state.settings.pinHash;
    if (!h) return true;
    await pinScreen({ title: '정보, 창조 그리고 실천', sub: '비밀번호 4자리를 눌러 주세요.', check: async (p) => (await hash(p)) === h });
    return true;
  }

  async function setPin() {
    const a = await pinScreen({ title: '새 비밀번호', sub: '숫자 4자리를 눌러 주세요.', cancellable: true });
    if (!a) return false;
    const b = await pinScreen({ title: '한 번 더', sub: '같은 숫자 4자리를 다시 눌러 주세요.', cancellable: true, check: async (p) => p === a });
    if (!b) return false;
    Store.state.settings.pinHash = await hash(a); await Store.save(true);
    UI.toast('비밀번호를 설정했어요.');
    return true;
  }
  async function verify() {
    const h = Store.state.settings.pinHash; if (!h) return true;
    const r = await pinScreen({ title: '지금 비밀번호', sub: '확인을 위해 지금 비밀번호를 눌러 주세요.', cancellable: true, check: async (p) => (await hash(p)) === h });
    return !!r;
  }
  async function lockNow() {
    UI.$('#app').hidden = true;
    await unlock();
    UI.$('#app').hidden = false;
  }

  window.Lock = { unlock, setPin, verify, lockNow };
})();
