#!/bin/bash
# Oscar Team Manager - local server launcher (macOS)
# Double-click this file to start the app. Keep the window open while the team is working.
cd "$(dirname "$0")"

# If background auto-start is installed, just restart the service (no Terminal needed)
if [ -f "$HOME/Library/LaunchAgents/com.oscar.teammanager.plist" ]; then
  echo "أوسكار يعمل بالخلفية — إعادة تشغيله بآخر نسخة..."
  launchctl kickstart -k gui/$(id -u)/com.oscar.teammanager
  for i in $(seq 1 60); do curl -s -o /dev/null "http://localhost:5050/api/remote/status" && break; sleep 2; done
  open "http://localhost:5050"
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  for p in /opt/homebrew/bin /usr/local/bin "$HOME/.nvm/versions/node/"*/bin; do
    [ -x "$p/node" ] && export PATH="$p:$PATH"
  done
fi
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js غير مثبت. ثبّته من https://nodejs.org ثم أعد التشغيل."
  read -r -p "اضغط Enter للإغلاق"
  exit 1
fi

if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  echo "تثبيت المكتبات لأول مرة (يحتاج إنترنت مرة واحدة)..."
  npm install --no-audit --no-fund || { read -r -p "فشل التثبيت. اضغط Enter"; exit 1; }
fi

if [ ! -f dist/index.html ] || [ -n "$(find src index.html -newer dist/index.html 2>/dev/null | head -1)" ]; then
  echo "تجهيز الواجهة..."
  npm run build || { read -r -p "فشل التجهيز. اضغط Enter"; exit 1; }
fi

PORT="${PORT:-5050}"  # 5000 is used by AirPlay on macOS
export PORT
# If an older copy of the app is still running, stop it so the new version can start
OLD_PIDS=$(lsof -ti tcp:"$PORT" -sTCP:LISTEN 2>/dev/null)
if [ -n "$OLD_PIDS" ]; then
  echo "إيقاف النسخة القديمة التي ما زالت تعمل..."
  kill $OLD_PIDS 2>/dev/null; sleep 2
  OLD_PIDS=$(lsof -ti tcp:"$PORT" -sTCP:LISTEN 2>/dev/null)
  [ -n "$OLD_PIDS" ] && kill -9 $OLD_PIDS 2>/dev/null && sleep 1
fi
(sleep 4 && open "http://localhost:$PORT") &
echo "=============================================="
echo " Oscar Team Manager يعمل الآن"
echo " على هذا الجهاز:  http://localhost:$PORT"
echo " لا تغلق هذه النافذة أثناء العمل"
echo "=============================================="
npm start
