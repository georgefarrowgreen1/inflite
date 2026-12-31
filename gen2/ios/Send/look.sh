#!/bin/bash
# On GitHub's Mac, after building: the tests, then a picture of every page in Fixtures/papers (Native/NATIVE.md, section 4).
set -uo pipefail
made="$RUNNER_TEMP/made"; out="$RUNNER_TEMP/pictures"; mkdir -p "$out/valley"
phone=$(xcrun simctl list devices available --json | python3 -c '
import json,re,sys
d=json.load(sys.stdin)["devices"]
# (there are kinds of iOS for one iPhone alone, with its name after the number)
at={k:[int(n) for n in re.search(r"iOS-(\d+(?:-\d+)*)",k)[1].split("-")] for k in d if re.search(r"iOS-2[67]-\d+",k)}
for k in sorted(at, key=lambda k:(at[k],-len(k)), reverse=True):
    for x in d[k]:
        if x["name"].startswith("iPhone") and "Pro" in x["name"]: print(x["udid"]); sys.exit()')
[ -n "$phone" ] || { echo "::error::There’s no iPhone with iOS 26 or 27 on this Mac."; xcrun simctl list devices available | head -30; exit 1; }
xcrun simctl boot "$phone"; xcrun simctl bootstatus "$phone" -b > /dev/null
bad=0
tests() { # NAME WHICH
  TEST_RUNNER_VALLEY_OUT="$out/valley" xcodebuild test-without-building -project InFlite.xcodeproj -scheme InFlite -configuration LiveDebug -destination "platform=iOS Simulator,id=$phone" \
    -derivedDataPath "$made" -only-testing:"$2" CODE_SIGNING_ALLOWED=NO > "$out/$1.log" 2>&1; local was=$?
  grep -E "Test Case .*(passed|failed)|Executed .* tests" "$out/$1.log" | sort -u | cut -c1-200 | tail -40; [ $was = 0 ] || grep -E "error:|failed" "$out/$1.log" | sort -u | cut -c1-400 | head -40; return $was
}
# (a branch with `quick` in its name: what's worked out, and the pages in Send/new.txt only, light and dark. For a first look at new ones; a release has all of it)
quick=""; [[ "${GITHUB_REF_NAME:-}" == *quick* ]] && quick=1
# (one with `touch` in it: only what presses the app)
[[ "${GITHUB_REF_NAME:-}" == *strain* ]] || {
[[ "${GITHUB_REF_NAME:-}" == *touch* ]] || tests tests InFliteTests || bad=1
[ -n "$quick" ] || {
# (what presses the app is an app itself, put together from Apple's own once its signature's made: an iPhone that finds it broken says it's never heard of it)
presses="$made/Build/Products/LiveDebug-iphonesimulator/InFliteTouches-Runner.app"
codesign --force --deep --sign - "$presses" 2>&1 | tail -1; xcrun simctl install "$phone" "$presses" || echo "what presses the app wouldn't go on"
one=InFliteTouches/TouchTests/testTheWeatherIsLookedAbout
( for i in $(seq 1 200); do sleep 20; p=$(pgrep -f 'LiveDebug.*InFlite.app/InFlite|/InFlite.app/InFlite' | head -1); [ -n "$p" ] && { sample "$p" 1 -file "$out/sample-$i.txt" > /dev/null 2>&1; echo "$(date +%T) $p $(ps -o %cpu=,rss= -p "$p")" >> "$out/how.txt"; }; done ) & watcher=$!
TEST_RUNNER_VALLEY_OUT="$out/valley" xcodebuild test-without-building -project InFlite.xcodeproj -scheme InFlite -configuration LiveDebug -destination "platform=iOS Simulator,id=$phone" -derivedDataPath "$made" -only-testing:InFliteTouches/TouchTests CODE_SIGNING_ALLOWED=NO > "$out/one.log" 2>&1; bad=$?
kill $watcher; grep -E "Test Case .*(started|passed|failed)|error:" "$out/one.log" | cut -c1-220; echo WEATHER; sed -n "/testTheWeatherIsLookedAbout\]' started/,/testTheWeatherIsLookedAbout\]' \(passed\|failed\)/p" "$out/one.log" | cut -c1-200 | tail -170; echo "HOW"; cat "$out/how.txt"
for f in $(ls -t ~/Library/Logs/DiagnosticReports/*.ips ~/Library/Logs/DiagnosticReports/*/*.ips ~/Library/Logs/DiagnosticReports/InFlite*.ips 2>/dev/null | grep -i inflite | sort -u | head -4); do echo "REPORT $f"; python3 - "$f" <<'P'
import json,sys
t=open(sys.argv[1]).read(); h,b=t.split('\n',1)
try: d=json.loads(b)
except Exception as e: print('unread',e,t[:600]); sys.exit()
print(d.get('procName'),d.get('captureTime'),d.get('exception'),d.get('termination'),str(d.get('asi'))[:900])
im=d.get('usedImages',[])
for i,x in enumerate(d.get('threads',[])):
    if x.get('triggered') or i==0:
        print('THREAD',i,x.get('name'),x.get('queue'))
        for f in x.get('frames',[])[:46]: print('  ',(im[f['imageIndex']].get('name') or '?')[:26],(f.get('symbol') or hex(f.get('imageOffset',0)))[:150],f.get('sourceFile',''),f.get('sourceLine',''))
P
done
for f in $(ls -t "$out"/sample-*.txt 2>/dev/null | head -14); do echo "SAMPLE $f"; grep -m1 "Physical footprint:" "$f"; awk '/Thread_/{n++} n==1' "$f" | grep "InFlite" | awk '{$1=$1};1' | cut -c1-170 | awk '!s[$0]++' | head -14; done
exit $bad
tests touches InFliteTouches || { grep -q "Failed to install or launch" "$out/touches.log" && { sleep 20; tests touches InFliteTouches; }; } || bad=1
}
}
small() { sips -s format jpeg -s formatOptions 60 --resampleWidth "$3" "$1" --out "$RUNNER_TEMP/small.jpg" > /dev/null 2>&1 && base64 -i "$RUNNER_TEMP/small.jpg" | tr -d '\n' | fold -w 4000 | sed "s/^/PIC $2 /"; echo; }
[[ "${GITHUB_REF_NAME:-}" == *touch* ]] && { for f in "$out"/valley/touch-*.png; do [ -f "$f" ] && small "$f" "$(basename "$f" .png).jpg" 700; done; exit $bad; }
app="$made/Build/Products/LiveDebug-iphonesimulator/InFlite.app"; id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")
xcrun simctl install "$phone" "$app"; xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged --batteryLevel 100
[ -n "$quick" ] || {
# How much work the pages are (Native/Frame/Strain.swift)
its="$(xcrun simctl get_app_container "$phone" "$id" data)/Documents/strain.txt"; rm -f "$its"
went=$(xcrun simctl launch --terminate-running-process "$phone" "$id" -IFGallery all -IFStrain 1) || echo "STRAIN: it wouldn't open"
# (where the time goes while it moves between pages, for a branch that only measures)
[[ "${GITHUB_REF_NAME:-}" == *strain* ]] && { for n in $(seq 1 60); do grep -q "STRAIN news" "$its" 2> /dev/null && break; sleep 0.5; done; sample "${went##* }" 8 2 -mayDie -file "$out/sample.txt" > /dev/null 2>&1; python3 Send/where.py "$out/sample.txt"; }
for n in $(seq 1 100); do grep -q "STRAIN done" "$its" 2> /dev/null && break; sleep 2; done; cat "$its" 2> /dev/null || { echo "STRAIN said nothing"; xcrun simctl spawn "$phone" launchctl list | grep "$id" || echo "the app stopped"; }
[[ "${GITHUB_REF_NAME:-}" == *strain* ]] && exit 0
}
# Whether a picture has nothing on it: made small, one of a single colour takes hardly any room
nothing() { sips -s format jpeg -s formatOptions 60 -Z 900 "$1" --out "$RUNNER_TEMP/small.jpg" > /dev/null 2>&1; [ "$(stat -f %z "$RUNNER_TEMP/small.jpg" 2> /dev/null || echo 0)" -lt 13000 ]; }
# (the first time it’s opened it can take longer than a picture waits)
xcrun simctl launch "$phone" "$id" -IFGallery look > /dev/null; sleep 15
for theme in light dark; do
  xcrun simctl ui "$phone" appearance $theme
  for name in $(ls Fixtures/papers | sed 's/^paper-//;s/\.json$//'); do
    [ -n "$quick" ] && ! grep -qx "$name" Send/new.txt && continue
    [ -z "$quick" ] && [ $theme = dark ] && ! grep -qE "^(today|people|library|money|chat|settings|mail|ride-.*)$" <<< "$name" && continue
    xcrun simctl launch --terminate-running-process "$phone" "$id" -IFGallery "$name" > /dev/null || { echo "$name didn't open"; bad=1; }
    case $name in today*|sign-in*|weather*|fitness|route|ask*|mind-*|season|week|ride-*) sleep 12;; *) sleep 5;; esac; xcrun simctl io "$phone" screenshot --type=jpeg "$out/$name-$theme.jpg" > /dev/null 2>&1
    # (a picture of nothing: a slow Mac hadn't drawn it yet. One that's still nothing a good while later has something wrong with it)
    for more in 8 20; do nothing "$out/$name-$theme.jpg" || break; sleep $more; xcrun simctl io "$phone" screenshot --type=jpeg "$out/$name-$theme.jpg" > /dev/null 2>&1; done
    nothing "$out/$name-$theme.jpg" && echo "$name-$theme: still nothing drawn"
    # (all of the list first: grep stopping early would look like the app had)
    going=$(xcrun simctl spawn "$phone" launchctl list); [[ "$going" == *"$id"* ]] || { echo "$name: the app stopped"; bad=1; }
  done
done
# Fitness and Library further down, and in the largest words an iPhone has
near() { # NAME PAPER HOW-LARGE ARGS
  local name=$1 paper=$2 ends=$3; shift 3; xcrun simctl launch --terminate-running-process "$phone" "$id" -IFGallery "$paper" "$@" > /dev/null; sleep 9; xcrun simctl io "$phone" screenshot --type=jpeg "$out/fit-$name-$ends.jpg" > /dev/null 2>&1
}
for theme in light dark; do
  xcrun simctl ui "$phone" appearance $theme
  [ -n "$quick" ] || for one in "mid fitness-front 560" "week fitness-front 1010" "foot fitness-front 9000" "done fitness-done 430"; do set -- $one; near "$1" "$2" $theme -IFDown "$3"; done
  for one in money files lists; do near "room-$one" library-front $theme -IFOpen $one; done
  near room-drawing library-front $theme -IFDown 90
done
near room-half library-front dark -IFOpen money -IFSwipe half
near room-whole library-front dark -IFOpen money -IFSwipe whole
near room-first library-front dark -IFSwipe whole
xcrun simctl ui "$phone" content_size accessibility-extra-extra-extra-large
[ -n "$quick" ] || for one in "top fitness-front 0" "down fitness-front 700" "low fitness-front 1700" "seven fitness-front 2500" "did fitness-done 430"; do set -- $one; near "$1" "$2" large -IFDown "$3"; done
near room-top library-front large; for one in money files notes; do near "room-$one" library-front large -IFOpen $one; done
xcrun simctl ui "$phone" content_size large
[ -n "$quick" ] || {
# The weather further down, and what its tiles open
xcrun simctl ui "$phone" appearance light
for one in "tiles weather -IFDown 640" "more weather -IFDown 1350" "places weather -IFDown 9000" "next-tiles weather-next -IFDown 640" "wind weather -IFOpen wind" "moon weather -IFOpen moon" "rain weather-next -IFOpen rain" "ride-figures ride-on -IFOpen figures" "ride-locked ride-on -IFOpen lock" "ride-more ride-on -IFOpen more"; do
  set -- $one; xcrun simctl launch --terminate-running-process "$phone" "$id" -IFGallery "$2" "$3" "$4" > /dev/null; sleep 11; xcrun simctl io "$phone" screenshot --type=jpeg "$out/sky-$1.jpg" > /dev/null 2>&1
done
# The largest words an iPhone has, on the pages with the most on them
xcrun simctl ui "$phone" appearance light; xcrun simctl ui "$phone" content_size accessibility-extra-extra-extra-large
for name in today people chat money astra astra-ride weather sign-in ride-on ride-ready; do
  xcrun simctl launch --terminate-running-process "$phone" "$id" -IFGallery "$name" > /dev/null; sleep 5; xcrun simctl io "$phone" screenshot --type=jpeg "$out/$name-large.jpg" > /dev/null 2>&1
  # (one that’s still busy by then may never come: what it’s busy with)
  sleep 4; pid=$(pgrep -nx InFlite); busy=$(ps -o %cpu= -p "${pid:-0}" | cut -d. -f1 | tr -d ' ')
  [ "${busy:-0}" -gt 80 ] && { echo "$name at the largest size: busy ($busy%)"; sample "$pid" 2 -file "$out/$name-busy.txt" > /dev/null 2>&1; sed -n '/Call graph/,$p' "$out/$name-busy.txt" | head -150 | cut -c1-240 | sed 's/^/BUSY /'; }
done
}
# Why anything stopped, and small copies of the pictures, in the log itself: every page here is made up, and not everyone who builds this can fetch an artifact
sleep 3; for f in ~/Library/Logs/DiagnosticReports/InFlite*.ips; do [ -f "$f" ] && cp "$f" "$out/" && python3 - "$f" <<'P'
import json,sys
_,body=open(sys.argv[1]).read().split("\n",1); d=json.loads(body); t=d["threads"][d.get("faultingThread",0)]
print("CRASH",sys.argv[1].split("/")[-1],d.get("procLaunch"),d.get("exception",{}).get("type"),str(d.get("termination",{}).get("indicator")),str(d.get("asi",""))[:400])
for x in t["frames"][:22]: print("CRASH   ",d["usedImages"][x["imageIndex"]].get("name"),str(x.get("symbol",x.get("imageOffset")))[:200],x.get("sourceFile",""),x.get("sourceLine",""))
P
done
for f in "$out"/*.jpg; do [ -f "$f" ] && small "$f" "$(basename "$f")" 390; done
# (the widgets have names of their own: Tests/WidgetPictures.swift)
for f in "$out"/valley/*.png; do [ -f "$f" ] || continue; n=$(basename "$f" .png); case $n in widget-*) ;; *) n="valley-$n";; esac; small "$f" "$n.jpg" 390; done
exit $bad
