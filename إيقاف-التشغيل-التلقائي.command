#!/bin/bash
LABEL=com.oscar.teammanager
launchctl bootout gui/$(id -u)/$LABEL 2>/dev/null
rm -f "$HOME/Library/LaunchAgents/$LABEL.plist" 2>/dev/null
echo "✓ تم إيقاف أوسكار وإلغاء التشغيل التلقائي. للتشغيل مرة ثانية: start-oscar.command أو تشغيل-تلقائي.command"
