import Foundation

/// The line at the foot of every page of Ask’s, and the one row over it.
enum FootLine {
  /// The way back to the foot there was before: no, and the app doesn’t say it has the line (`can.talk`), so the page never tells it of one, and one that’s told anyway is passed over (`hasLine`). It takes a new app. `talks` in app/src/native/here.ts does the same for everybody, without one.
  static let isOn = true

  static let high: Double = 62
  static let side: Double = 20
  /// From the bottom of the screen, on a phone with no button: where the menu is, so that the orb’s in one place.
  static let up: Double = 22
  /// And over the keyboard.
  static let overKeys: Double = 14
  /// Between the two.
  static let gap: Double = 18
  /// How long gold can’t be pressed for after its words change, in seconds.
  static let rest = 0.4
  /// The slot and the line over this much of the screen: gold goes to the end of the page, and the line stays.
  static let most = 0.4
  /// How long somebody has to think better of a message that’s going, in seconds. (app/src/screens/ask/mind/talk-wait.ts counts them. This only draws it.)
  static let waits = 10.0

  // MARK: What’s in it

  /// The sign and the orb, joined.
  static func capsule(wide: Double) -> Double { wide < 390 ? 80 : 96 }
  static let capsuleHigh: Double = 50
  /// From the capsule’s end to the line’s.
  static let capsuleIn: Double = 6
  /// From the line’s end to the middle of the orb, which is where the menu’s is.
  static let orb: Double = 31
  /// From the capsule’s start to the middle of its sign.
  static func sign(wide: Double) -> Double { wide < 390 ? 20 : 26 }
  /// Before the cursor.
  static func lead(wide: Double) -> Double { wide >= 430 ? 24 : wide >= 400 ? 22 : wide >= 390 ? 20 : 18 }
  /// The cursor, and between it and the words.
  static let cursor: Double = 2.2
  static let after: Double = 7
  /// Where their own words begin, after what forgets them.
  static let typed: Double = 55
  /// The line’s own width, where the screen’s this wide.
  static func across(wide: Double) -> Double { min(wide - side * 2, 460) }
  /// What’s left for the words.
  static func room(wide: Double, hasCross: Bool) -> Double { across(wide: wide) - (hasCross ? typed : lead(wide: wide) + cursor + after) - capsule(wide: wide) - capsuleIn - 6 }

  // MARK: How large its words are

  /// `text`: how much larger somebody has their text than it comes, 1 being as it comes. The line itself is as tall whatever they have.
  static func size(wide: Double, text: Double = 1) -> Double { min(30, (wide >= 430 ? 18.5 : wide >= 400 ? 18 : wide >= 390 ? 17.5 : 17) * text) }
  static func gold(wide: Double, text: Double = 1) -> Double { min(44, (size(wide: wide) + 1.5) * text) }
  static func quiet(wide: Double, text: Double = 1) -> Double { min(30, (size(wide: wide) - 0.5) * text) }
  /// What’s in the slot may go on to a second line.
  static func isTwo(text: Double) -> Bool { text > 1.12 }
  /// The row over it is less tall on a short phone, and taller for large text. The line never is, so the orb never moves.
  static func slot(tall: Double, text: Double = 1) -> Double {
    let least: Double = tall < 700 ? 52 : 60
    return isTwo(text: text) ? max(least, (min(44, 20 * text) * 2.4 + 16).rounded()) : least
  }
  /// There’s room for gold over the line. Otherwise it’s the last thing on the page.
  static func holdsGold(tall: Double, text: Double, isLargest: Bool) -> Bool { !isLargest || slot(tall: tall, text: text) + gap + high + up <= tall * most }

  /// The ways of saying it, for the first of them that fits to be the one. At the largest sizes it’s only the shortest.
  static func ways(_ saying: MindSaying, isLargest: Bool) -> [String] {
    let all = [saying.words] + (saying.less ?? [])
    return isLargest ? [all.last ?? saying.words] : all
  }

  // MARK: The page over it

  /// How much of the foot of the page is kept clear for it. It’s the same whether or not there’s anything in the slot, so that nothing on the page moves as that comes and goes: all but where nothing’s been asked, and over the keyboard.
  /// `down`: how far the foot’s let down. `grown`: how much taller the line is for what they’re typing.
  static func clear(slot: MindFootNow.Slot, atRest: MindFootNow.Slot, isStart: Bool, isOverKeys: Bool, down: Double, tall: Double, text: Double, grown: Double) -> Double {
    let hasRow = isOverKeys ? slot != .nothing : !isStart || atRest != .nothing
    return high - down + 12 + grown + (hasRow ? gap + self.slot(tall: tall, text: text) : 0)
  }

  /// How much of the ten seconds is left, 1 to 0.
  static func left(till: Date, now: Date) -> Double { min(1, max(0, till.timeIntervalSince(now) / waits)) }

  // MARK: How it stands out

  /// How much white is over the glass, at its top and its foot. It’s the lightest thing down there: what’s in the slot is only a breath of it.
  static let light: (top: Double, foot: Double) = (0.27, 0.22)
  static let edge: (top: Double, foot: Double) = (0.62, 0.2)
  static let quietLight = 0.09

  /// How bright a colour is, 0 to 1, as the eye has it. Red, green and blue, each 0 to 1.
  static func bright(_ c: [Double]) -> Double {
    let of = c.map { $0 <= 0.04045 ? $0 / 12.92 : pow(($0 + 0.055) / 1.055, 2.4) }
    return of.count == 3 ? 0.2126 * of[0] + 0.7152 * of[1] + 0.0722 * of[2] : 0
  }
  static func over(_ under: [Double], _ ink: [Double], _ much: Double) -> [Double] { zip(under, ink).map { $0 * (1 - much) + $1 * much } }
  static func apart(_ a: [Double], _ b: [Double]) -> Double {
    let one = bright(a), two = bright(b)
    return (max(one, two) + 0.05) / (min(one, two) + 0.05)
  }
}

/// Whether what’s in the slot can be pressed yet. Its words can change as a finger’s on its way to them, and then it isn’t what they meant.
struct MindRest: Equatable {
  /// When its words last changed.
  var changed: Date
  /// `began`: when the finger came down.
  func may(began: Date, rests: Bool) -> Bool { began.timeIntervalSince(changed) >= (rests ? FootLine.rest : 0) }
}

/// What’s typed in the line.
enum FootTyped {
  /// The most of it there can be, in letters.
  static let most = 20_000
  /// What to ask, where what’s just changed is Return being pressed; nil for anything else. The box has more than one line, so to the phone Return is only another letter. A word may be put right as it’s pressed, and lines that are pasted are theirs to keep.
  static func returned(_ now: String, was: String) -> String? {
    guard now.filter(\.isNewline).count == was.filter(\.isNewline).count + 1 else { return nil }
    let more = now.count - was.count
    if let last = now.last, last.isNewline, more <= 5 { return String(now.dropLast()) }
    return more == 1 ? was : nil
  }
}

/// What the foot’s doing: what its slot holds, and what its line is. Nil where the page hasn’t a line, which is the foot from before.
struct MindFootNow: Equatable {
  /// What they’re at.
  enum Hands: Equatable {
    case rest
    /// The keyboard’s up, and the cursor’s in the line.
    case types
    /// It’s hearing them.
    case talks
    /// The cursor’s in something it’s written.
    case note
  }
  enum Slot: Equatable {
    case nothing
    case gold(id: String, label: String, going: Bool)
    case quiet([Act])
    case doing(String, stop: String?, till: Date?)
    /// They’re putting a note right: what says they’ve finished.
    case done

    /// Which sort it is, so that one that only changes isn’t taken for another.
    var kind: Int {
      switch self {
      case .nothing: 0
      case .gold: 1
      case .quiet: 2
      case .doing: 3
      case .done: 4
      }
    }
  }
  enum Line: Equatable {
    /// What it says, or their own words that they’ve left there.
    case rests(hasWords: Bool)
    case types(hasWords: Bool)
    case talks
  }
  var slot: Slot
  var line: Line
  /// There isn’t room for gold here, so it’s the last thing on the page.
  var isGoldInPage = false

  /// `hasWords`: there’s something in the line that hasn’t been asked. Gold isn’t there while there is, nor for the moment before the page has what’s just been asked (`isSent`).
  static func of(_ mind: MindPart?, hands: Hands, hasWords: Bool, isSent: Bool = false, holdsGold: Bool = true) -> MindFootNow? {
    guard let mind, mind.hasLine else { return nil }
    let isUnsaid = hasWords || isSent
    switch hands {
    case .talks: return MindFootNow(slot: .nothing, line: .talks)
    case .note:
      let its = doing(mind)
      return MindFootNow(slot: its == .nothing ? .done : its, line: .rests(hasWords: hasWords))
    case .types: return MindFootNow(slot: isUnsaid ? doing(mind) : might(mind), line: .types(hasWords: hasWords))
    case .rest:
      let its = isUnsaid ? doing(mind) : slot(mind)
      if !holdsGold, case .gold = its { return MindFootNow(slot: .nothing, line: .rests(hasWords: hasWords), isGoldInPage: true) }
      return MindFootNow(slot: its, line: .rests(hasWords: hasWords))
    }
  }
  private static func slot(_ mind: MindPart) -> Slot {
    switch mind.pill.slot {
    case .gold(let id, let label, let going): .gold(id: id, label: label, going: going)
    case .quiet(let acts): acts.isEmpty ? .nothing : .quiet(acts)
    case .doing(let words, let stop, let till): .doing(words, stop: stop, till: till)
    case nil: .nothing
    }
  }
  /// What it’s doing can be stopped whatever’s being typed: a message inside its ten seconds most of all.
  private static func doing(_ mind: MindPart) -> Slot { if case .doing = mind.pill.slot { return slot(mind) } else { return .nothing } }
  private static func might(_ mind: MindPart) -> Slot {
    if case .doing = mind.pill.slot { return slot(mind) }
    let next = Array((mind.pill.next ?? []).prefix(2))
    return next.isEmpty ? .nothing : .quiet(next)
  }
}
