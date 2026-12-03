#!/bin/bash
# دبل كليك مرة واحدة: أوسكار يشتغل بالخلفية بدون Terminal، ويبدأ لحاله مع تشغيل الماك
cd "$(dirname "$0")"
DIR="$(pwd)"
LABEL=com.oscar.teammanager
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
chmod +x "$DIR/oscar-service.sh"
mkdir -p "$HOME/Library/LaunchAgents"
# stop any copy running in a Terminal window
OLD=$(lsof -ti tcp:5050 -sTCP:LISTEN 2>/dev/null); [ -n "$OLD" ] && kill $OLD 2>/dev/null && sleep 2
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$DIR/oscar-service.sh</string></array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>20</integer>
  <key>StandardOutPath</key><string>$DIR/oscar.log</string>
  <key>StandardErrorPath</key><string>$DIR/oscar.log</string>
</dict></plist>
PL
launchctl bootout gui/$(id -u)/$LABEL 2>/dev/null
launchctl bootstrap gui/$(id -u) "$PLIST" && launchctl kickstart -k gui/$(id -u)/$LABEL
echo "=============================================="
echo " ✓ أوسكار صار يشتغل بالخلفية"
echo " • تقدر تسكّر هذه النافذة"
echo " • يبدأ لحاله كل ما تشغّل الماك وتسجّل دخول"
echo " • يرجع يشتغل لحاله إذا وقف لأي سبب"
echo " • للإيقاف: دبل كليك على «إيقاف-التشغيل-التلقائي.command»"
echo "=============================================="
echo "جاري التشغيل... (أول مرة قد تأخذ دقيقة)"
for i in $(seq 1 60); do curl -s -o /dev/null "http://localhost:5050/api/remote/status" && break; sleep 2; done
open "http://localhost:5050/install"
