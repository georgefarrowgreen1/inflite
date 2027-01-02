import Foundation

/// A message that’s held, reacted to or answered where it is: what’s drawn on its bubble, what’s pressed, and where everything goes round it. Pure, and tested.
enum TalkHold {
  /// The switch back: off, the app doesn’t say it can (`can.marks`), the page tells it nothing of this, and a chat is as it was.
  static let isOn = true

  // MARK: Its reactions

  /// A disc for the one they’ve given by themselves, and a capsule for anything else. `total` is only there when it’s more than is shown.
  enum Look: Equatable { case none, mine(String), several([TalkPart.Mark], total: Int?) }
  static func look(_ marks: [TalkPart.Mark]?) -> Look {
    guard let marks, let first = marks.first else { return .none }
    if marks.count == 1, first.mine == true, first.n == 1 { return .mine(first.r) }
    let shown = Array(marks.prefix(3)), all = marks.reduce(0) { $0 + $1.n }
    return .several(shown, total: all > shown.count ? all : nil)
  }
  /// The one that’s theirs already.
  static func given(_ marks: [TalkPart.Mark]?) -> String? { marks?.first { $0.mine == true }?.r }
  /// (a heart’s written in two ways, and is the one heart)
  static func same(_ a: String, _ b: String) -> Bool { bare(a) == bare(b) }
  private static func bare(_ r: String) -> String { String(String.UnicodeScalarView(r.unicodeScalars.filter { $0.value != 0xfe0f })) }
  /// What’s pressed when `r` is chosen: nothing when it’s theirs already, which takes it off.
  static func value(_ r: String, given: String?) -> String { given.map { same($0, r) } == true ? "" : r }
  /// The reactions as they’ll be once the page has heard. `pressed` is nothing for one that’s taken off, and nil where nothing’s been pressed.
  static func now(_ marks: [TalkPart.Mark]?, pressed: String?, six: [TalkPart.Six] = []) -> [TalkPart.Mark] {
    let marks = marks ?? []
    guard let pressed, !same(pressed, given(marks) ?? "") else { return marks }
    var out: [TalkPart.Mark] = marks.compactMap { mark in
      guard mark.mine == true else { return mark }
      return mark.n > 1 ? TalkPart.Mark(r: mark.r, n: mark.n - 1) : nil
    }
    if pressed.isEmpty { return out }
    if let at = out.firstIndex(where: { same($0.r, pressed) }) {
      out[at].n += 1
      out[at].mine = true
      out[at].says = nil
    } else {
      out.append(TalkPart.Mark(r: pressed, n: 1, mine: true, says: "\(name(pressed, six)) from you"))
    }
    return out
  }
  static func name(_ r: String, _ six: [TalkPart.Six]) -> String { six.first { same($0.r, r) }?.name ?? r }
  /// The first emoji in what’s been typed, or nil where there’s none.
  static func emoji(_ typed: String) -> String? {
    typed.first { one in
      guard let first = one.unicodeScalars.first, first.properties.isEmoji else { return false }
      return first.properties.isEmojiPresentation || one.unicodeScalars.contains { $0.value == 0xfe0f }
    }.map { String($0) }
  }

  // MARK: What can be done with it

  /// In the order they’re said. One this app doesn’t know has its words all the same, and is pressed by its id.
  static func rows(_ hold: TalkPart.Hold, can: [String], more: Bool) -> [TalkPart.HoldAct] { hold.acts.filter { can.contains($0.id) && ($0.more == true) == more } }
  /// What the page knows it by when it’s pressed: what’s to be done, and with which.
  static func key(_ act: String, _ id: String) -> String { "\(act):\(id)" }

  // MARK: Where everything goes

  /// The tops and the heights of the three of them.
  struct Place: Equatable {
    var strip: Double
    var said: Double
    var saidTall: Double
    var menu: Double
    var menuTall: Double
  }
  /// The message stays where it was if there’s room over and under it. If there isn’t it’s moved just enough; then it’s cut, though never to less than 96, and only then does the menu scroll. `strip` and
  /// `menu` are how tall those are, and nothing where there’s none.
  static func place(top: Double, tall: Double, room: ClosedRange<Double>, strip: Double, menu: Double, gap: Double = 10) -> Place {
    let over = strip > 0 ? strip + gap : 0, between = menu > 0 ? gap : 0, all = room.upperBound - room.lowerBound
    let saidTall = min(tall, max(96, all - over - between - menu)), menuTall = menu > 0 ? min(menu, max(min(menu, 100), all - over - saidTall - between)) : 0
    let said = max(room.lowerBound + over, min(top, room.upperBound - menuTall - between - saidTall))
    return Place(strip: said - over, said: said, saidTall: saidTall, menu: said + saidTall + between, menuTall: menuTall)
  }
  /// Seven places across, the six and the plus, in as much room as there is.
  static func stripWide(_ room: Double) -> Double { min(400, room) }
  static func spot(_ wide: Double) -> Double { wide / 7 }
  /// How far in from the left something begins: from the message’s own side, and never off the edge.
  static func left(from: Double, to: Double, isMine: Bool, wide: Double, room: ClosedRange<Double>) -> Double { max(room.lowerBound, min(isMine ? to - wide : from, room.upperBound - wide)) }

  // MARK: Pulled to the right, to answer it

  /// It goes this far with the finger, and is answered from here on.
  static let far = 72.0, enough = 56.0
  static func pulled(_ by: Double) -> Double { max(0, min(far, by)) }
  /// `ended` is 0 for a pull that was taken away, which never answers.
  static func answers(reached: Double, ended: Double) -> Bool { ended != 0 && reached >= enough }
}
