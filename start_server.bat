@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 이북 미리보기: http://localhost:8765/   (끝내려면 이 창을 닫으세요)
start "" http://localhost:8765/
where py >nul 2>nul && (py -m http.server 8765 & goto :eof)
where python >nul 2>nul && (python -m http.server 8765 & goto :eof)
echo 파이썬이 필요해요. README.md 를 참고하세요.
pause
