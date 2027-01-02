#!/bin/bash
# On GitHub's Mac, after building: the tests, then a picture of every page in Fixtures/papers (Native/NATIVE.md, section 4).
# look.sh ease: only whether each can be read, pressed and heard (Touches/EaseTests.swift), which is long and has a Mac to itself.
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
# What the presses are at when nothing more is said of them for a while: a run that's stopped for taking too long otherwise says nothing at all
quiet() { # LOG
  local was=-1 now n=0 pid
  while sleep 60; do
    now=$(stat -f %z "$1" 2>/dev/null || echo 0); if [ "$now" = "$was" ]; then n=$((n + 1)); else n=0; fi; was=$now
    case $n in 6|14|30) ;; *) continue;; esac
    echo "QUIET for $n minutes, and the last of it was:"; tail -12 "$1" | cut -c1-240 | sed 's/^/QUIET /'; ps -Ao %cpu,etime,comm -r | head -8 | cut -c1-160 | sed 's/^/QUIET /'
    pid=$(pgrep -nx InFlite) && { sample "$pid" 2 -file "$out/quiet-$n.txt" > /dev/null 2>&1; sed -n '/Call graph/,$p' "$out/quiet-$n.txt" | head -90 | cut -c1-220 | sed 's/^/QUIET /'; }
  done
}
tests() { # NAME "WHICH…" ["ALL BUT…"]
  # (a press that never ends is stopped, said to have failed, and the rest go on. The first page any app shows on a new Mac can take eleven minutes)
  local long=() eye=""; [ "$1" = touches ] && { long=(-test-timeouts-enabled YES -default-test-execution-time-allowance 1200 -maximum-test-execution-time-allowance 1200); quiet "$out/$1.log" & eye=$!; }
  local which=() one; for one in $2; do which+=(-only-testing:"$one"); done; for one in ${3:-}; do which+=(-skip-testing:"$one"); done
  TEST_RUNNER_VALLEY_OUT="$out/valley" xcodebuild test-without-building -project InFlite.xcodeproj -scheme InFlite -configuration LiveDebug -destination "platform=iOS Simulator,id=$phone" \
    -derivedDataPath "$made" "${which[@]}" ${long[@]+"${long[@]}"} CODE_SIGNING_ALLOWED=NO 2>&1 | tee "$out/$1.log" | { if [ "$1" = touches ]; then grep --line-buffered -E "Test Case .*(passed|failed)|error:" | sed -l "s/^/AS IT GOES /" | cut -c1-300; else cat > /dev/null; fi; }; local was=${PIPESTATUS[0]}; [ -z "$eye" ] || kill "$eye" 2> /dev/null
  grep -E "Test Case .*(passed|failed)|Executed .* tests|^WARM |^STEP " "$out/$1.log" | sort -u | cut -c1-200 | tail -40; [ $was = 0 ] || grep -E "error:|failed" "$out/$1.log" | sort -u | cut -c1-9000 | head -40; return $was
}
# (what presses the app is an app itself, put together from Apple's own once its signature's made: an iPhone that finds it broken says it's never heard of it)
presser() {
  local its="$made/Build/Products/LiveDebug-iphonesimulator/InFliteTouches-Runner.app"
  codesign --force --deep --sign - "$its" 2>&1 | tail -1; xcrun simctl install "$phone" "$its" || echo "what presses the app wouldn't go on"
}
# (nor is it a fault of ours when what presses the app never got as far as its first test: Apple's own wait for it to start ran out)
pressed() { tests "$@" || { { grep -q "Failed to install or launch" "$out/$1.log" || ! grep -q "Test Case" "$out/$1.log"; } && { echo "None of it began: once more"; sleep 20; tests "$@"; }; }; }
if [ "${1:-}" = ease ]; then
  presser
  pressed ease-list InFliteTouches/EaseTests/testWhatsKnownIsKnownWhereItsSaid && pressed ease-list InFliteTouches/EaseTests/testTheListIsRight || bad=1
  pressed ease-list InFliteTouches/EaseTests/testWhatsWrittenIsReadBack || bad=1
  # (stopped part way, which is the Mac's doing as a rule, it goes on from the page it had come to. Whatever's never seen fails at the end)
  look() { pressed "$1" "InFliteTouches/EaseTests/$2" || { echo "It stopped part way: on it goes"; sleep 10; pressed "$1" "InFliteTouches/EaseTests/$2"; } || true; }
  for n in 1 2 3 4 5; do look "ease-$n" "testEveryPage$n"; done
  xcrun simctl ui "$phone" content_size accessibility-extra-extra-extra-large
  look ease-large testInTheLargestWords
  pressed ease-told InFliteTouches/EaseTests/testNothingNew || bad=1
  for f in ordinary large; do cat "$out/valley/ease-$f.txt" 2> /dev/null || { echo "::error::Nothing was said of the $f ones."; bad=1; }; done
  exit $bad
fi
# (a branch with `quick` in its name: what's worked out, and the pages in Send/new.txt only, light and dark. For a first look at new ones; a release has all of it)
quick=""; [[ "${GITHUB_REF_NAME:-}" == *quick* ]] && quick=1
# look.sh touch-1, touch-2: what presses the app, in two halves of about as long, each on a Mac of its own: one Mac runs out of time. The second has whatever isn't named here, so a new one's never left out.
# (`pretend` in the branch's name: only those with a pretend page, for a fault in one of them)
# (`few`: only those named in Send/few.txt, to be sure of a mend before all of them)
first="InFliteTouches/TouchTests InFliteTouches/PretendTests InFliteTouches/ChatTouches InFliteTouches/LockTouches"; touch=""
case "${1:-}" in
  touch-1) touch=1; presser; if [[ "${GITHUB_REF_NAME:-}" == *few* ]]; then pressed touches "$(grep -v '^#' Send/few.txt | tr '\n' ' ')"; elif [[ "${GITHUB_REF_NAME:-}" == *pretend* ]]; then pressed touches InFliteTouches/PretendTests; else pressed touches "$first"; fi || bad=1;;
  touch-2) touch=1; presser; pressed touches InFliteTouches "$first InFliteTouches/EaseTests" || bad=1;;
  *) [[ "${GITHUB_REF_NAME:-}" == *strain* ]] || tests tests InFliteTests || bad=1;;
esac
# Why the app stopped, whenever it did. (One that kept iOS waiting for too long is ended by it, and says so in what it was ended for)
crashes() {
sleep 3; for f in ~/Library/Logs/DiagnosticReports/InFlite*.ips; do [ -f "$f" ] && cp "$f" "$out/" && python3 - "$f" <<'P'
import json,sys
_,body=open(sys.argv[1]).read().split("\n",1); d=json.loads(body); t=d["threads"][d.get("faultingThread",0)]
print("CRASH",sys.argv[1].split("/")[-1],d.get("procLaunch"),d.get("exception",{}).get("type"),str(d.get("termination",{}).get("indicator")),str(d.get("asi",""))[:400])
for x in t["frames"][:22]: print("CRASH   ",d["usedImages"][x["imageIndex"]].get("name"),str(x.get("symbol",x.get("imageOffset")))[:200],x.get("sourceFile",""),x.get("sourceLine",""))
P
done
}
small() { sips -s format jpeg -s formatOptions 60 --resampleWidth "$3" "$1" --out "$RUNNER_TEMP/small.jpg" > /dev/null 2>&1 && base64 -i "$RUNNER_TEMP/small.jpg" | tr -d '\n' | fold -w 4000 | sed "s/^/PIC $2 /"; echo; }
[ -n "$touch" ] && { for f in "$out"/valley/touch-*.png; do [ -f "$f" ] && small "$f" "$(basename "$f" .png).jpg" 700; done; [ $bad = 0 ] || crashes; exit $bad; }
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
    [ -z "$quick" ] && [ $theme = dark ] && ! grep -qE "^(today|people|library|money|chat.*|settings|lock|mail|ride-.*|fits.*|shelf.*)$" <<< "$name" && continue
    xcrun simctl launch --terminate-running-process "$phone" "$id" -IFGallery "$name" > /dev/null || { echo "$name didn't open"; bad=1; }
    case $name in today*|sign-in*|weather*|fitness|fits*|shelf*|route|ask*|mind-*|talk-*|season|week|ride-*) sleep 12;; *) sleep 5;; esac; xcrun simctl io "$phone" screenshot --type=jpeg "$out/$name-$theme.jpg" > /dev/null 2>&1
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
  # (Fitness’s seven: All is among the pages above)
  for one in ready week shape power race ride; do near "fits-$one" fits $theme -IFOpen $one; done
  near fits-foot fits $theme -IFDown 9000
  # (and Library’s, each as it opens and read to its foot; and the ones that are laid out in another way with something not there, `kept` as it’s opened on before the web page has started. A page that’s been read down has Search and + in the menu’s room)
  for one in mail money files notes lists trips; do near "shelf-$one" shelf $theme -IFOpen $one; near "shelf-$one-foot" shelf $theme -IFOpen $one -IFDown 9000; done
  near shelf-down shelf $theme -IFDown 230; near shelf-foot shelf $theme -IFDown 9000
  for one in "quiet mail" "first mail" "first money" "first files" "first notes" "first lists" "first trips" "guest files" "hidden money" "sealed notes" "sealed files" "sealed lists" "done lists" "away trips" "half mail" "half trips" "purse money" "purse files" "purse-plain money" "purse-behind money" "purse-waits money" "purse-over money" "purse-loose money" "plain money" "few files" "few trips" "kept money" "kept files" "kept notes" "kept lists"; do set -- $one; near "shelf-$1-$2" "shelf-$1" $theme -IFOpen "$2"; done
done
# What’s locked: each of the three under its cover, a face that isn’t theirs, and a phone with no passcode
for theme in light dark; do
  xcrun simctl ui "$phone" appearance $theme
  for one in "money money" "mail mail" "chats chat"; do set -- $one; near "lock-$1" "$2" $theme -IFLocks "$1"; done
done
near lock-failed money dark -IFLocks money -IFFace no; near lock-code money dark -IFLocks money -IFFace code
near fits-half fits dark -IFOpen week -IFSwipe half
# (and each picture that’s held, as it is with a finger on it)
for one in ready shape power ride; do near "fits-$one-held" fits dark -IFOpen $one -IFHold 1; done
near shelf-half shelf dark -IFOpen money -IFSwipe half; near shelf-whole shelf dark -IFOpen money -IFSwipe whole
for one in money files; do near "shelf-$one-held" shelf dark -IFOpen $one -IFHold 1; done
# (what Money’s gone into: a colour, a cost and the year, each as it opens and read to its foot; and a year with a month that wasn’t seen)
for theme in light dark; do
  xcrun simctl ui "$phone" appearance $theme
  for one in sort:food try year; do near "purse-${one%%:*}" shelf-purse $theme -IFOpen money -IFShow $one; near "purse-${one%%:*}-foot" shelf-purse $theme -IFOpen money -IFShow $one -IFDown 9000; done
done
near purse-year-gap shelf-purse-year dark -IFOpen money -IFShow year; near purse-year-held shelf-purse dark -IFOpen money -IFShow year -IFHold 1
near room-half library-front dark -IFOpen money -IFSwipe half
near room-whole library-front dark -IFOpen money -IFSwipe whole
near room-first library-front dark -IFSwipe whole
xcrun simctl ui "$phone" content_size accessibility-extra-extra-extra-large
[ -n "$quick" ] || for one in "top fitness-front 0" "down fitness-front 700" "low fitness-front 1700" "seven fitness-front 2500" "did fitness-done 430"; do set -- $one; near "$1" "$2" large -IFDown "$3"; done
near room-top library-front large; for one in money files notes; do near "room-$one" library-front large -IFOpen $one; done
for one in all ready week shape power race ride; do near "fits-$one" fits large -IFOpen $one; done
for one in all mail money files notes lists trips; do near "shelf-$one" shelf large -IFOpen $one; done
near purse-money shelf-purse large -IFOpen money; for one in sort:food try year; do near "purse-${one%%:*}" shelf-purse large -IFOpen money -IFShow $one; done
near lock-money money large -IFLocks money; near lock-code money large -IFLocks money -IFFace code
xcrun simctl ui "$phone" content_size large
[ -n "$quick" ] || {
# The weather further down, and what its tiles open
xcrun simctl ui "$phone" appearance light
for one in "tiles weather -IFDown 640" "more weather -IFDown 1350" "places weather -IFDown 9000" "next-tiles weather-next -IFDown 640" "wind weather -IFOpen wind" "moon weather -IFOpen moon" "rain weather-next -IFOpen rain" "ride-figures ride-on -IFOpen figures" "ride-locked ride-on -IFOpen lock" "ride-more ride-on -IFOpen more"; do
  set -- $one; xcrun simctl launch --terminate-running-process "$phone" "$id" -IFGallery "$2" "$3" "$4" > /dev/null; sleep 11; xcrun simctl io "$phone" screenshot --type=jpeg "$out/sky-$1.jpg" > /dev/null 2>&1
done
# The largest words an iPhone has, on the pages with the most on them
xcrun simctl ui "$phone" appearance light; xcrun simctl ui "$phone" content_size accessibility-extra-extra-extra-large
for name in today people chat money astra astra-ride weather sign-in ride-on ride-ready inside-on; do
  xcrun simctl launch --terminate-running-process "$phone" "$id" -IFGallery "$name" > /dev/null; sleep 5; xcrun simctl io "$phone" screenshot --type=jpeg "$out/$name-large.jpg" > /dev/null 2>&1
  # (one that’s still busy by then may never come: what it’s busy with)
  sleep 4; pid=$(pgrep -nx InFlite); busy=$(ps -o %cpu= -p "${pid:-0}" | cut -d. -f1 | tr -d ' ')
  [ "${busy:-0}" -gt 80 ] && { echo "$name at the largest size: busy ($busy%)"; sample "$pid" 2 -file "$out/$name-busy.txt" > /dev/null 2>&1; sed -n '/Call graph/,$p' "$out/$name-busy.txt" | head -150 | cut -c1-240 | sed 's/^/BUSY /'; }
done
}
# Why anything stopped, and small copies of the pictures, in the log itself: every page here is made up, and not everyone who builds this can fetch an artifact
crashes
for f in "$out"/*.jpg; do [ -f "$f" ] && small "$f" "$(basename "$f")" 390; done
# (the widgets have names of their own: Tests/WidgetPictures.swift)
for f in "$out"/valley/*.png; do [ -f "$f" ] || continue; n=$(basename "$f" .png); case $n in widget-*) ;; *) n="valley-$n";; esac; small "$f" "$n.jpg" 390; done
exit $bad
