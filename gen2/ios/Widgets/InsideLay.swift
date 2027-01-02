// A session indoors, laid out along the width there is: the parts as blocks, and what they’ve given over them. The app’s page and the lock screen both draw it, so it’s here and it knows
// nothing of either.
import Foundation

/// How hard a part is, in a word. One it doesn’t know is in the middle.
enum InsideTone: String, CaseIterable {
  case easy, rest, mid, hard

  init(_ word: String?) { self = word.flatMap { InsideTone(rawValue: $0) } ?? .mid }

  /// The colour of a block that’s behind them: what’s to come is the same with less of it, whatever it’s over. And of its words, which are lighter so they can be read at arm’s length.
  var block: UInt32 {
    switch self {
    case .easy: 0x6fb1eb
    case .rest: 0xc1c8d2
    case .mid: 0xff9e5e
    case .hard: 0xed504b
    }
  }
  var words: UInt32 {
    switch self {
    case .easy: 0x8fc4f2
    case .rest: 0xc1c8d2
    case .mid: 0xffb98c
    case .hard: 0xf6a087
    }
  }
}

struct InsideLay: Equatable {
  /// Where each begins and how wide it is, as shares of the whole.
  private let starts: [Double], wides: [Double]
  private let room: Double, gap: Double

  /// `wides`: how long each part is, as shares of whatever they come to.
  init(_ wides: [Double], room: Double) {
    let good = wides.map { $0.isFinite ? max(0, $0) : 0 }, whole = good.reduce(0, +), room = max(0, room)
    let its = whole > 0 ? good.map { $0 / whole } : []
    var at = 0.0
    starts = its.map { wide in
      defer { at += wide }
      return at
    }
    self.wides = its
    self.room = room
    // (a session of sprints has a hundred parts: the gaps never take more than a quarter of it)
    gap = its.count > 1 ? min(3, room * 0.25 / Double(its.count - 1)) : 0
  }

  private var filled: Double { room - gap * Double(max(0, wides.count - 1)) }

  func block(_ i: Int) -> (x: Double, wide: Double) { (starts[i] * filled + gap * Double(i), wides[i] * filled) }
  /// How far along that is when so much of the session’s behind them, 0 to 1: what’s in a part is over its own block.
  func x(_ part: Double) -> Double {
    let part = part.isFinite ? min(1, max(0, part)) : 0
    guard !wides.isEmpty else { return part * room }
    guard part < 1 else { return room }
    let i = starts.lastIndex { $0 <= part + 1e-9 } ?? 0
    return min(room, part * filled + gap * Double(i))
  }

  struct Spot: Equatable { var x, y: Double }
  /// What they’ve given: a line for each stretch that was heard, and where they are now. `line`: each 0 (nothing) to 1 (the most), spread evenly through the session, with nothing where nothing was heard.
  /// `at`: how much is behind them. With no session it fills the width, and now’s at the end of it.
  func trace(_ line: [Double?], at: Double, tall: Double) -> (pieces: [[Spot]], now: Spot?) {
    guard !line.isEmpty else { return ([], nil) }
    let each = 1 / Double(line.count), last = line.lastIndex { $0 != nil }
    var pieces: [[Spot]] = [], piece: [Spot] = []
    for (i, value) in line.enumerated() {
      if let value, value.isFinite { piece.append(Spot(x: x((Double(i) + 0.5) * each), y: tall * (1 - min(1, max(0, value))))) } else if !piece.isEmpty {
        pieces.append(piece)
        piece = []
      }
    }
    if !piece.isEmpty { pieces.append(piece) }
    guard let last, let end = pieces.last?.last else { return (pieces, nil) }
    guard !wides.isEmpty else { return (pieces, end) }
    // (not heard for a while: there’s nowhere to say they are)
    guard at - (Double(last) + 0.5) * each <= 2.5 * each else { return (pieces, nil) }
    let now = Spot(x: max(end.x, x(at)), y: end.y)
    if now.x > end.x { pieces[pieces.count - 1].append(now) }
    return (pieces, now)
  }
}
