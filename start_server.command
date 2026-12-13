#!/bin/bash
# 맥: 더블클릭하면 이 폴더를 임시 웹서버로 열고 브라우저에서 이북을 보여줘요. (끝내려면 이 창을 닫으세요)
cd "$(dirname "$0")"
PORT=8765
URL="http://localhost:$PORT/"
( sleep 1.5; open "$URL" ) &
echo "이북 미리보기: $URL   (끝내려면 이 창을 닫으세요)"
if command -v python3 >/dev/null 2>&1; then
  python3 -m http.server $PORT
elif command -v ruby >/dev/null 2>&1; then
  ruby -run -e httpd . -p $PORT
else
  echo "python3 또는 ruby 가 필요해요. README.md 를 참고하세요."; read -n 1 -p "아무 키나 누르면 닫혀요"
fi
