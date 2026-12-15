(function(){
  function fail(msg){var m=document.getElementById('msg');if(m){m.style.display='flex';m.textContent=msg}}
  try {
    var data = window.BOOK_DATA;
    if (!data) throw new Error('data/book.js did not load');
    if (typeof window.startViewer !== 'function') throw new Error('viewer/viewer.js did not load');
    window.startViewer(data);
  } catch (e) {
    fail('뷰어를 불러오지 못했어요.\n' + (e && e.message || e));
    console.error(e);
  }
})();
