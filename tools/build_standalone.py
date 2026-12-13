#!/usr/bin/env python3
"""index.html + viewer.css + viewer.js + data/book.json + images/ 를
하나의 HTML 파일(그림까지 포함)로 합쳐서 dist/ 폴더에 만들어요.
아이패드·아이폰으로 보낼 때나 파일 하나로 열고 싶을 때 쓰세요.
파이썬 3만 있으면 돼요(추가 설치 없음):   python3 tools/build_standalone.py
"""
import base64, json, mimetypes, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def read(p, mode='r'):
    with open(os.path.join(ROOT, p), mode, **({} if 'b' in mode else {'encoding': 'utf-8'})) as f:
        return f.read()

MIME = {'.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
        '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif'}

html = read('index.html')
css = read('viewer.css')
js = read('viewer.js')
data = json.loads(read('data/book.json'))

asset_data, total = {}, 0
for key, path in data.get('assets', {}).items():
    full = os.path.join(ROOT, path)
    if not os.path.exists(full):
        print(f'[경고] 파일이 없어요: {path}  (book.json 의 assets["{key}"])')
        continue
    ext = os.path.splitext(path)[1].lower()
    mime = MIME.get(ext) or mimetypes.guess_type(path)[0] or 'application/octet-stream'
    raw = read(path, 'rb')
    total += len(raw)
    asset_data[path] = f'data:{mime};base64,' + base64.b64encode(raw).decode()

def safe(s):  # </script> 가 코드 안에 있어도 깨지지 않게
    return s.replace('</', '<\\/')

assert '<link rel="stylesheet" href="viewer.css">' in html and '<script src="viewer.js"></script>' in html
html = html.replace('<link rel="stylesheet" href="viewer.css">', '<style>\n' + css + '\n</style>')
inject = ('<script>window.__DATA__=' + safe(json.dumps(data, ensure_ascii=False)) +
          ';window.__ASSET_DATA__=' + safe(json.dumps(asset_data)) + ';</script>\n' +
          '<script>\n' + safe(js) + '\n</script>')
html = html.replace('<script src="viewer.js"></script>', inject)

out_dir = os.path.join(ROOT, 'dist'); os.makedirs(out_dir, exist_ok=True)
out = os.path.join(out_dir, 'Sol_Tooth_Town_Adventure_standalone.html')
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
print(f'완료! 그림 {len(asset_data)}장({total//1024}KB) 포함 → {os.path.relpath(out, ROOT)} ({os.path.getsize(out)//1024}KB)')
