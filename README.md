# 솔이의 치아마을 모험 — 분리형 이북 프로젝트

뷰어 코드는 그대로 유지하고, **에피소드 텍스트·설정(`data/book.json`)**, **미니게임(`games/`)**, **일러스트/임시 이미지(`images/`)**를 분리한 구조입니다.

## 폴더 구성

- `index.html`: 스타일 및 뷰어/미니게임 스크립트 로더
- `viewer.js`: 공통 이북 뷰어(레이아웃, 페이지 넘김·WebGL 페이지 컬, 한/영 및 한국어 조사 처리, 게임 모듈 연결)
- `games/brushing.js`: 양치 미니게임 모듈(문질러 닦기, 거품/별 파티클, HUD 및 완료 배너)
- `games/game-registry.js`: 미니게임 이름과 모듈 팩토리를 연결하는 레지스트리
- `data/book.json`: 스토리 문구(`ko`/`en`), 스프레드(`spreads`), 페이지(`pages`), 이미지 매핑(`assets`), 미니게임 좌표(`game`)
- `images/`: 일러스트 및 미니게임 에셋 + 빈 페이지(`ifc`, `ibc`, `bc`)용 임시 이미지(`placeholder-*.webp`)

## 빈 페이지 임시 이미지 교체 방법

1. `ifc`(속표지), `ibc`(뒷속표지), `bc`(뒤표지)는 현재 `images/placeholder-*.webp`를 가리키고 있습니다.
2. 실제 일러스트 파일이 준비되면 같은 파일명으로 덮어쓰거나, `data/book.json`의 `assets` 경로와 `pages`의 `image` / `placeholder` 값을 수정하세요.
