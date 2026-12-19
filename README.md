# 치아마을 모험 — 이북 프로젝트

| 바꾸고 싶은 것 | 파일 |
| :-- | :-- |
| 색·폰트·레이아웃·넘김 속도·게임 밸런스 등 **모든 동작 설정** | `config.js` |
| 이야기 문구(ko/en)·페이지/스프레드·이미지 경로·몬스터 좌표·UI 문구 | `data/book.json` |
| 일러스트 / 게임 에셋 | `images/` |

`index.html`(스타일), `viewer.js`(뷰어), `games/brushing.js`(미니게임)는 보통 수정할 필요가 없어요.

- 이름 개인화: `?name=솔&en=Sol` (조사는 `{n:은/는}` 형식으로 자동 처리)
- 빈 페이지(`ifc`, `ibc`, `bc`) 임시 이미지는 `images/placeholder-*.webp` 를 같은 이름으로 덮어쓰면 교체돼요.
- `fetch`를 쓰므로 로컬 서버로 열어야 해요: `python3 -m http.server`
