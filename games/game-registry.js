/* 미니게임 레지스트리 (games/game-registry.js) */
(function () {
  window.GAME_REGISTRY = {
    brushing: (ctx) => {
      if (!window.BOOK_GAMES || !window.BOOK_GAMES.brushing) {
        throw new Error('Brushing game module is not loaded');
      }
      return window.BOOK_GAMES.brushing(ctx);
    }
  };
})();
