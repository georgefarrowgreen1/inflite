#!/bin/bash
# What the valley is made with (Native/Valley/*.metal). Since Xcode 26 it's fetched apart from Xcode, and not every one of GitHub's Macs has it.
set -uo pipefail
has() { xcrun metal --version > /dev/null 2>&1; }
has || xcodebuild -downloadComponent MetalToolchain || { sleep 20; xcodebuild -downloadComponent MetalToolchain; }
# (it's put in its place a moment after it says it's come, and asked before that it isn't there)
for _ in $(seq 1 30); do has && break; sleep 2; done
has || { echo "::error::Apple's Metal compiler isn't on this Mac, and wouldn't come."; xcrun metal --version; exit 1; }
xcrun metal --version | head -1
