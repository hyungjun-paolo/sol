# Sol Tooth Town Adventure — Modular eBook

## Folder structure

- `index.html`: viewer entry page. Keep this at the repository root for GitHub Pages.
- `viewer/viewer.css`: viewer appearance and layout styles.
- `viewer/viewer.js`: page-turning, rendering, touch, and brushing-game logic.
- `viewer/app.js`: loads the book data and starts the viewer.
- `data/book.js`: all book text, page order, spreads, child defaults, and image asset paths.
- `images/`: cover, story spread, and brushing-game images.

## How to edit later

- Change story text, page labels, page order, or image mapping: edit `data/book.js`.
- Replace artwork: replace the corresponding file under `images/` while keeping the same filename and format, or update the path in `data/book.js`.
- Change viewer design or behavior: edit files under `viewer/`.

## Image format

The supplied artwork was extracted as WebP. If replacing an image with PNG, update the matching path in `data/book.js` from `.webp` to `.png` and place the PNG at that path. Do not only rename the extension; convert the image format.

## Run / publish

The viewer loads `data/book.js` as a regular script, so `index.html` can be opened directly with `file://` as well as from GitHub Pages or another static host.

For GitHub Pages, upload the contents of this folder to the repository root (not the parent folder), then set Settings → Pages → Deploy from a branch → `main` → `/ (root)`. Make sure `index.html` is at the repository root.

## Personalization

The viewer supports URL query parameters `name`, `en`, and `call`, for example:
`?name=민준&en=Minjun&call=민준이는`


## 실행 방식 (수정본)
- `index.html`을 직접 열어도 실행되도록 책 데이터는 `data/book.js`에서 불러옵니다.
- 책 내용 수정: `data/book.js`의 `window.BOOK_DATA` 객체를 수정하세요. JSON 형식과 동일한 구조입니다.
- 이미지 수정: `images/` 폴더의 파일을 교체하거나 경로를 데이터에 맞게 수정하세요.
- 뷰어 수정: `viewer/viewer.js`, `viewer/viewer.css`, `viewer/app.js`를 수정하세요.
- 웹 배포: 이 폴더 안의 파일과 폴더를 저장소 최상위에 업로드하고 `index.html`을 시작 파일로 사용하세요.
