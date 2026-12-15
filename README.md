# Sol Tooth Town Adventure — Modular eBook

## Folder structure

- `index.html`: viewer entry page. Keep this at the repository root for GitHub Pages.
- `viewer/viewer.css`: viewer appearance and layout styles.
- `viewer/viewer.js`: page-turning, rendering, touch, and brushing-game logic.
- `viewer/app.js`: loads the book data and starts the viewer.
- `data/book.json`: all book text, page order, spreads, child defaults, and image asset paths.
- `images/`: cover, story spread, and brushing-game images.

## How to edit later

- Change story text, page labels, page order, or image mapping: edit `data/book.json`.
- Replace artwork: replace the corresponding file under `images/` while keeping the same filename and format, or update the path in `data/book.json`.
- Change viewer design or behavior: edit files under `viewer/`.

## Image format

The supplied artwork was extracted as WebP. If replacing an image with PNG, update the matching path in `data/book.json` from `.webp` to `.png` and place the PNG at that path. Do not only rename the extension; convert the image format.

## Run / publish

This version loads `data/book.json` using `fetch()`, so opening `index.html` directly via `file://` may be blocked by browser security rules. Use a local web server or publish the folder with GitHub Pages / another static host.

For GitHub Pages, upload the contents of this folder to the repository root (not the parent folder), then set Settings → Pages → Deploy from a branch → `main` → `/ (root)`. Make sure `index.html` is at the repository root.

## Personalization

The viewer supports URL query parameters `name`, `en`, and `call`, for example:
`?name=민준&en=Minjun&call=민준이는`
