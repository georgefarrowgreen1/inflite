import Foundation

/// A figure on a page of Ask’s, held to see where it’s from. What it’s from is the web page’s to say (app/src/native/mind-held.ts): here it’s only where the figure is in its words, and how the day under it is laid out.
enum HeldFigure {
  /// The way back to titles that only say: no, and the app doesn’t say it can (`can.held`), so the page never tells it of a figure, and one that’s told anyway is passed over (`holds`). It takes a new app. `FACTS.on` in app/src/screens/ask/next/facts-on.ts does the same for everybody, without one.
  static let isOn = true

  // MARK: Where it is

  struct Spot: Equatable {
    let held: MindHeld
    let range: Range<String.Index>
  }
  /// Each that’s in these words, in the order they’re read. The same figure may be there twice, so each is looked for from where the last one ended, and one that isn’t there is left out.
  static func spots(_ all: [MindHeld], in words: String, _ place: MindHeld.Place) -> [Spot] {
    var from = words.startIndex, out: [Spot] = []
    for held in all where held.place == place && !held.put.isEmpty {
      guard let range = words.range(of: held.put, range: from..<words.endIndex) else { continue }
      out.append(Spot(held: held, range: range))
      from = range.upperBound
    }
    return out
  }
  /// Words are drawn as one thing, so which of them a finger’s on can’t be told: held anywhere, it’s the first figure in them.
  static func first(_ all: [MindHeld], _ place: MindHeld.Place) -> MindHeld? { all.first { $0.place == place } }
  /// What’s before the one that’s lit, it, and what’s after. Nil where none of these is.
  static func parts(_ words: String, _ all: [MindHeld], _ place: MindHeld.Place, lit: String?) -> (before: String, lit: String, after: String)? {
    guard let lit, let range = spots(all, in: words, place).first(where: { $0.held.id == lit })?.range else { return nil }
    return (String(words[..<range.lowerBound]), String(words[range]), String(words[range.upperBound...]))
  }

  // MARK: Which page it’s of

  /// The page, for what’s open on it: another answer may have a figure of the same name.
  static func page(_ mind: MindPart) -> String { [mind.asked, mind.figure, mind.title].map { $0 ?? "" }.joined(separator: "\n") }
  struct Open: Equatable {
    let id: String
    let page: String
    func held(on mind: MindPart?) -> MindHeld? { mind.flatMap { its in HeldFigure.page(its) == page ? its.holds.first { $0.id == id } : nil } }
  }

  // MARK: How it’s laid out

  /// How far it is down to the next, in points. By the root of the minutes, so that three hours is a good deal more than half an hour and the whole of it’s still seen at once.
  static func gap(_ minutes: Int?) -> Double { min(tallest, max(shortest, 4.2 * Double(max(0, minutes ?? 0)).squareRoot())) }
  static let shortest: Double = 14, tallest: Double = 56

  static func spoken(_ row: MindHeld.Row) -> String { [row.time, row.title, row.detail].compactMap { $0 }.joined(separator: ". ") }
}

extension MindPart {
  /// Those that can be held: each by a name of its own, and in the words that are there. None while it looks or writes, as the words are still to change; and none without the line, which is where more’s said about one.
  var holds: [MindHeld] {
    guard HeldFigure.isOn, hasLine, !held.isEmpty, !writing, state == .made || state == .done else { return [] }
    var names = Set<String>()
    let all = held.filter { names.insert($0.id).inserted }
    // (a title that’s only a figure is drawn as one, and says what the title says)
    return [(title, MindHeld.Place.title), (says, .says)].flatMap { words, place in words.map { HeldFigure.spots(all, in: $0, place).map(\.held) } ?? [] }
  }
}
