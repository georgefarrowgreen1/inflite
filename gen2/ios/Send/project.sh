#!/bin/bash
# Makes the Xcode project from project.yml, on one of GitHub's Macs. XcodeGen's own ready-made copy is used, as Homebrew has none for an Intel Mac
# and spends ten minutes building one. It's this version, with this sum, or it isn't used at all: Homebrew's is, then, however long that takes.
set -euo pipefail
cd "$(dirname "$0")/.."
version=2.49.1
sum=85a9fc411a8d0c1679093b9cd56f6cc4d6b360758eb8a0819cc730e10730f63b
at=$(mktemp -d)
if curl -fsSL -m 90 --retry 2 -o "$at/x.zip" "https://github.com/yonaskolb/XcodeGen/releases/download/$version/xcodegen.zip"; then
  got=$(shasum -a 256 "$at/x.zip" | cut -d' ' -f1)
  if [ "$got" = "$sum" ]; then unzip -q "$at/x.zip" -d "$at" && gen="$at/xcodegen/bin/xcodegen"; else echo "::warning::XcodeGen $version came with the sum $got, not $sum."; fi
fi
if [ -z "${gen:-}" ] || ! "$gen" --version; then brew install --quiet xcodegen; gen=xcodegen; fi
"$gen" generate
