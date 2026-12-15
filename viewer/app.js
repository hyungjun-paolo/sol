(async function(){
  function fail(msg){var m=document.getElementById('msg');if(m){m.style.display='flex';m.textContent=msg}}
  try {
    const response = await fetch('data/book.json', {cache:'no-store'});
    if (!response.ok) throw new Error('book.json ' + response.status);
    const data = await response.json();
    if (typeof window.startViewer !== 'function') throw new Error('Viewer script did not load');
    window.startViewer(data);
  } catch (e) {
    const message = location.protocol === 'file:'
      ? `이 폴더의 index.html을 바로 열면 브라우저 보안 제한으로 책 데이터를 읽지 못할 수 있어요.
로컬 웹서버 또는 GitHub Pages에서 열어 주세요.
README.md 참고`
      : `뷰어를 불러오지 못했어요.
${e && e.message || e}`;
    fail(message);
  }
})();
