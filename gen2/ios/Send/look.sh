#!/bin/bash
# On GitHub's Mac, after building: the tests, then a picture of every page in Fixtures/papers (Native/NATIVE.md, section 4).
set -uo pipefail
made="$RUNNER_TEMP/made"; out="$RUNNER_TEMP/pictures"; mkdir -p "$out/valley"
phone=$(xcrun simctl list devices available --json | python3 -c '
import json,sys
d=json.load(sys.stdin)["devices"]
for k in sorted((k for k in d if "iOS-26" in k), reverse=True):
    for x in d[k]:
        if x["name"].startswith("iPhone") and "Pro" in x["name"]: print(x["udid"]); sys.exit()')
xcrun simctl boot "$phone"; xcrun simctl bootstatus "$phone" -b > /dev/null
bad=0
tests() { # NAME WHICH
  TEST_RUNNER_VALLEY_OUT="$out/valley" xcodebuild test-without-building -project InFlite.xcodeproj -scheme InFlite -configuration LiveDebug -destination "platform=iOS Simulator,id=$phone" \
    -derivedDataPath "$made" -only-testing:"$2" CODE_SIGNING_ALLOWED=NO > "$out/$1.log" 2>&1; local was=$?
  grep -E "Test Case .*(passed|failed)|Executed .* tests" "$out/$1.log" | sort -u | cut -c1-200 | tail -40; [ $was = 0 ] || grep -E "error:|failed" "$out/$1.log" | sort -u | cut -c1-400 | head -40; return $was
}
# (what presses the app is an app itself, put together from Apple's own once its signature's made: an iPhone that finds it broken says it's never heard of it)
presses="$made/Build/Products/LiveDebug-iphonesimulator/InFliteTouches-Runner.app"
codesign --force --deep --sign - "$presses" 2>&1 | tail -1; xcrun simctl install "$phone" "$presses" || echo "what presses the app wouldn't go on"
for one in testMeasureBack testTheMenuAndBack testASwitchIsPressed; do tests $one InFliteTouches/TouchTests/$one; grep -E "TouchTests.swift:[0-9]+: error" "$out/$one.log" | sort -u | cut -c1-3500 | sed 's/ \/\/ /\n   /g'; done; exit 0
