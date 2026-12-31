#!/bin/bash
# Whether the app that people have can read the pages as they're made now: older.sh [WHERE-IT-IS]. The reader of the last one released (Native/Sums, which needs no
# Mac) is given each of today's Fixtures/papers. A page it can't read would show as the web's own to everybody who hasn't had the new app yet, so the way a page is
# said is changed behind a function like rooms10() in app/src/native/here.ts. It's told, and stops nothing being sent.
set -euo pipefail
from="${1:-origin/test/3-release}"; swiftc="${SWIFTC:-swiftc}"
cd "$(dirname "$0")/.."; new="${PAPERS:-$PWD/Fixtures/papers}"; top=$(git rev-parse --show-toplevel); its=$(mktemp -d); trap 'rm -rf "$its"' EXIT
git -C "$top" archive "$from" gen2/ios/Native/Sums gen2/ios/App | tar -x -C "$its"; its_app="$its/gen2/ios"
mkdir "$its/read"
# (what the bridge refuses a page with is all that's wanted of the bridge)
{ echo 'import Foundation'; grep -E '^enum BridgeCode' "$its_app/App/BridgeWords.swift"; } > "$its/read/code.swift"
cat > "$its/read/main.swift" <<'SWIFT'
import Foundation
var bad = 0, read = 0, more: [String] = [], passed: [String] = []
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
for file in try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil).sorted(by: { $0.path < $1.path }) where file.pathExtension == "json" {
  let name = file.deletingPathExtension().lastPathComponent
  let json = try JSONSerialization.jsonObject(with: Data(contentsOf: file)), at = (json as? [String: Any])?["at"] as? String ?? ""
  let named = at.split(separator: "/", omittingEmptySubsequences: false).first { !$0.isEmpty }.map(String.init) ?? ""
  // (a page of its own that it hasn't got is never sent to it. What's read off the web's may be anywhere)
  if !name.hasPrefix("paper-read"), at != NativePaths.wayIn, at != NativePaths.over, !NativePaths.isMade(at), !["note", "list", "day", "week"].contains(named) { passed.append(name); continue }
  do {
    if try Paper.read(json).hasMore { more.append(name) }
    read += 1
  } catch {
    bad += 1
    var why = "\(error)"
    if let data = try? Data(contentsOf: file) { do { _ = try JSONDecoder().decode(Paper.self, from: data) } catch { why = "\(error)" } }
    print("::error::The app that’s out can’t read \(name): \(why.prefix(400))")
  }
}
print("The app that’s out reads \(read) of today’s pages, and not \(bad).")
if !more.isEmpty { print("It says “See all of it” on: \(more.joined(separator: ", "))") }
if !passed.isEmpty { print("It hasn’t got: \(passed.joined(separator: ", "))") }
exit(bad == 0 && read > 0 ? 0 : 1)
SWIFT
"$swiftc" -swift-version 5 -suppress-warnings -o "$its/read/it" "$its/read/"*.swift "$its_app/Native/Sums/"*.swift "$its_app/App/RideFollow.swift"
"$its/read/it" "$new"
