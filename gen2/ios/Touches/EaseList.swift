import Foundation

/// Something on a page that somebody may not be able to read, press or hear.
struct EaseFound: Equatable {
  /// The made-up page it’s on, `today`; or `today:large`, in the largest words an iPhone has.
  let paper: String
  let type: String
  /// What’s written on it, or what Apple says of it.
  let words: String

  init(_ paper: String, _ type: String, _ words: String) {
    self.paper = paper
    self.type = type
    self.words = words.split(whereSeparator: \.isNewline).joined(separator: " ").trimmingCharacters(in: .whitespaces)
  }
  var line: String { "\(paper) \(type) \(words)" }
}

/// Fixtures/ease-known.txt: what’s known, and why it’s all right. Pure.
struct EaseList {
  struct Known: Equatable {
    /// `*` for any page, or `*:large`.
    let paper: String
    let type: String
    /// Any part of the words, `=You` for those and no more, or `*` for whatever they are.
    let words: String

    func has(_ found: EaseFound) -> Bool {
      let isPage = paper == found.paper || paper == "*" && !found.paper.hasSuffix(":large") || paper == "*:large" && found.paper.hasSuffix(":large")
      let isIts = words == "*" || (words.hasPrefix("=") ? found.words == String(words.dropFirst()) : found.words.contains(words))
      return isPage && type == found.type && isIts
    }
  }
  var known: [Known] = []
  /// Lines that can’t be used, as one that gives no reason can’t.
  var wrong: [String] = []
  /// It’s only being told, until what the first run finds has been put right or given a reason.
  var isOnlyTold = false

  init(_ text: String) {
    for line in text.split(whereSeparator: \.isNewline).map({ $0.trimmingCharacters(in: .whitespaces) }) where !line.isEmpty && !line.hasPrefix("#") {
      if line == "only told" {
        isOnlyTold = true
        continue
      }
      let halves = line.components(separatedBy: " # "), bits = halves[0].split(separator: " ", maxSplits: 2).map(String.init)
      guard halves.count == 2, bits.count == 3, !halves[1].trimmingCharacters(in: .whitespaces).isEmpty else {
        wrong.append(line)
        continue
      }
      known.append(Known(paper: bits[0], type: bits[1], words: bits[2].trimmingCharacters(in: .whitespaces)))
    }
  }

  /// What nobody’s said is all right.
  func fresh(_ found: [EaseFound]) -> [EaseFound] { found.filter { one in !known.contains { $0.has(one) } } }
  /// What’s on the list and isn’t so any more, of the pages that were looked at.
  func stale(_ found: [EaseFound], seen: [String]) -> [Known] {
    let isLarge = seen.contains { $0.hasSuffix(":large") }
    return known.filter { one in
      let wasSeen = one.paper == (isLarge ? "*:large" : "*") || seen.contains(one.paper)
      return wasSeen && !found.contains { one.has($0) }
    }
  }
  /// On the list for a page there isn’t.
  func strangers(_ papers: [String]) -> [Known] {
    known.filter { one in
      let name = one.paper.hasSuffix(":large") ? String(one.paper.dropLast(6)) : one.paper
      return name != "*" && !papers.contains(name)
    }
  }
}

/// What’s been looked at so far and what was found, written down page by page: `seen today`, then `found today clipped Lunch with`. Pure.
struct EaseKept {
  var seen: [String] = []
  var found: [EaseFound] = []

  init(_ text: String) {
    for line in text.split(whereSeparator: \.isNewline) {
      let bits = line.split(separator: " ", maxSplits: 3).map(String.init)
      if bits.count == 2, bits[0] == "seen" { seen.append(bits[1]) }
      if bits.count > 2, bits[0] == "found" { found.append(EaseFound(bits[1], bits[2], bits.count > 3 ? bits[3] : "")) }
    }
  }
  /// (what was found first, so that a page that’s down as seen has all of it)
  static func text(_ page: String, _ found: [EaseFound]) -> String { found.map { "found \($0.line)\n" }.joined() + "seen \(page)\n" }
}
