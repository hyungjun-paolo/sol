/* =========================================================================
   config.js — 모든 조정값은 여기서만 관리해요 (색·폰트·레이아웃·애니메이션·게임 밸런스)
   글/이미지/몬스터 좌표는 data/book.json, 이 파일은 "동작 설정"만 담당합니다.
   ========================================================================= */
window.CONFIG = {
  dataUrl: 'data/book.json',
  defaultLang: 'ko',

  /* 화면에 직접 보이는 시스템 문구 (책 본문/게임 문구는 book.json의 ui) */
  text: {
    loadError: 'data/book.json을 불러오지 못했어요. 로컬 서버 또는 뷰어로 열어 주세요.',
    viewerError: '뷰어를 불러오지 못했어요.\nSafari에서 링크로 다시 열어 주세요.'
  },

  /* 색상/폰트 — CSS 변수로 자동 적용됨 (index.html에서 var(--paper) 등으로 사용) */
  theme: {
    paper: '#F3EBDC',
    ink: '#3E3A34',
    sage: '#A8BCA0',
    mute: '#5f5a4f',
    glass: '251,245,234',        // 버튼/라벨 배경 RGB (투명도는 CSS에서 지정)
    shadow: '60,50,30',          // 그림자 RGB
    fontName: 'Gowun Batang',    // index.html의 Google Fonts 링크와 맞춰 주세요
    fontStack: '"Gowun Batang","Noto Serif KR","Nanum Myeongjo","AppleMyungjo","Batang",serif'
  },

  /* 레이아웃 / 렌더링 */
  layout: {
    twoPageMinWidth: 640,        // 이 폭 이상 + 가로형이면 2쪽 펼침
    twoPageMinRatio: 1,          // 가로/세로 비율 기준
    maxDpr: 2,
    maxPixels: 3.5e6             // 캔버스 최대 픽셀 수 (넘으면 DPR 자동 하향)
  },

  /* 페이지 그림/글자 카드 */
  page: {
    backdrop: { size: 24, veil: 'rgba(243,235,220,.22)' },  // 1쪽 모드에서 그림 위아래 여백을 채우는 흐린 배경
    art: { focusY: 0.4, focusXLeft: 0.8, focusXRight: 0.2 },
    spine: { width: 26, rgb: '40,28,12', alphaLeft: 0.13, alphaRight: 0.15 },
    cover: { minFont: 26, maxFont: 46, widthDiv: 12, enScale: 0.8, lineHeight: 1.35, top: 44, sidePad: 40 },
    story: {
      minFont: 18, maxFont: 26, widthDiv: 21, lineHeight: 1.65,
      marginMin: 12, marginRatio: 0.03, innerPad: 36, boxPadY: 32, textTop: 16, baseline: 0.72,
      bottomGapTwo: 8, bottomGapOne: 76, radius: 20,
      bg: 'rgba(246,238,224,.82)', shadow: 'rgba(60,50,30,.18)', shadowBlur: 18, shadowY: 4
    },
    glow: { color: 'rgba(251,245,234,.9)', blur: 3 }
  },

  /* 페이지 넘김 */
  turn: {
    ms: 600,                     // 한 장 넘김 시간
    queueMax: 12,                // 연타 시 대기열 최대 개수
    cache: 6,                    // 화면 텍스처 캐시 개수
    dragStartPx: 10,
    dragCompleteP: 0.3,          // 이 비율 이상 끌면 넘어감
    dragCompleteV: 0.5,          // 또는 이 속도 이상
    curl: { deg: 14, spreadRadius: 0.2, flatRadius: 0.085, flatRadiusGrow: 0.05, exitGap: 10 }
  },

  /* 양치 미니게임 */
  game: {
    module: 'brushing',
    focusX: 'monsters',          // 세로 화면 배경 가로 기준: 'monsters'(몬스터 중심) | 0.5(가운데) 등 0~1 값
    textMaxW: 680,               // 게임 화면 글자 카드 최대 폭
    frameMs: 30,                 // 최소 프레임 간격
    maxDt: 0.05,
    maxParticles: 180,
    monster: { minScale: 0.62, popScale: 0.3, popSpeed: 2.4, popRise: 34, shakeDecay: 3.5, wobbleStep: 1.7 },
    scrub: { radiusRatio: 0.03, hpPerPx: 1.15, tapStrength: 26, maxStep: 70, bubbleDist: 12 },
    brush: { heightRatio: 0.36, tilt: -0.12, wiggle: 0.09 },
    touchOffset: { x: 0.02, y: 0.09 },   // 손가락에 칫솔이 가리지 않도록 (보드 높이 비율)
    finish: { shineSec: 4, sweepSec: 1.25, burst: 68 }
  }
};

/* 테마를 CSS 변수로 반영 */
(function (t) {
  const s = document.documentElement.style;
  s.setProperty('--paper', t.paper); s.setProperty('--ink', t.ink); s.setProperty('--sage', t.sage);
  s.setProperty('--mute', t.mute); s.setProperty('--glass', t.glass); s.setProperty('--shadow', t.shadow);
  s.setProperty('--font', t.fontStack);
})(window.CONFIG.theme);
