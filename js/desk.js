/* 상주 프로그램(Tauri) 연결 도구. 웹 브라우저에서 열면 아무 일도 하지 않습니다. */
(function () {
  const T = window.__TAURI__ || null;
  const invoke = (cmd, args) => (T ? T.core.invoke(cmd, args || {}) : Promise.resolve(null));
  const listen = (ev, fn) => (T ? T.event.listen(ev, (e) => fn(e.payload)) : Promise.resolve(() => {}));
  function openUrl(url) {
    if (T) return invoke('plugin:opener|open_url', { url });
    window.open(url, '_blank', 'noopener');
    return Promise.resolve();
  }
  // 바깥 주소 링크는 프로그램 안이 아니라 평소 쓰는 브라우저로 엽니다
  function catchLinks(root) {
    if (!T) return; // 웹 브라우저에서는 원래대로
    (root || document).addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      if (a.closest('[contenteditable="true"]') && !(e.ctrlKey || e.metaKey)) return; // 글 고치는 중에는 Ctrl+클릭으로
      const href = a.getAttribute('href') || '';
      if (/^(https?:|mailto:)/i.test(href)) { e.preventDefault(); openUrl(href); }
    });
  }
  // 글 속의 주소를 눌리는 링크로 바꿉니다 (이미 HTML 이스케이프된 글에 씀)
  const linkify = (escaped) => escaped.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,)\]}'"!?]/g, (u) => `<a href="${u}">${u}</a>`);
  window.Desk = { isApp: !!T, invoke, listen, openUrl, catchLinks, linkify };
})();
