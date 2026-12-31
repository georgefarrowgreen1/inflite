import Foundation

/// Where things are on Fitness’s bar, its arc and its week, worked out by itself so that it can be tested. In points, from the top left corner of what they’re drawn in.
enum FitsSums {
  struct Spot: Equatable {
    var x: Double
    var y: Double
    init(_ x: Double, _ y: Double) {
      self.x = x
      self.y = y
    }
  }

  // MARK: The arc

  /// How far round it goes to either side of its top, in degrees.
  static let turn = 112.0
  /// Where so much of it is: 0 its beginning, 1 its end.
  static func angle(_ part: Double) -> Double { turn * (2 * RoomsSums.within(part) - 1) }
  /// A place on it. 0 degrees is its top, and they go round as a clock does.
  static func on(_ angle: Double, centre: Spot, round: Double) -> Spot {
    let a = angle * .pi / 180
    return Spot(centre.x + round * sin(a), centre.y - round * cos(a))
  }

  /// A piece of it: from where to where, and how far it’s filled.
  struct Piece: Equatable {
    var from: Double
    var to: Double
    var filled: Double
  }
  /// The arc in as many pieces as it’s made of, in the same place: each as long as the most it could be, and filled as far as it got.
  static func pieces(_ items: [(got: Double, of: Double)], gap: Double = 15) -> [Piece] {
    let all = items.reduce(0) { $0 + max(0, $1.of) }, room = turn * 2 - gap * Double(max(0, items.count - 1))
    guard all > 0, room > 0 else { return [] }
    var at = -turn
    return items.map { item in
      let long = room * max(0, item.of) / all, piece = Piece(from: at, to: at + long, filled: at + (item.of > 0 ? long * RoomsSums.within(item.got / item.of) : 0))
      at += long + gap
      return piece
    }
  }

  // MARK: The week

  /// Points to a minute: 1.38, or fewer where the longest day would be taller than there’s room for.
  static func scale(_ days: [FitsWeek.Day], tall: Double, most: Double = 1.38) -> Double {
    let longest = days.map { max($0.was?.all ?? 0, $0.ahead?.all ?? 0) }.max() ?? 0
    return longest > 0 ? min(most, tall / longest) : most
  }
  /// Which day’s under a finger.
  static func day(_ x: Double, wide: Double) -> Int? { PlanSums.under(x, wide: wide, count: 7) }

  // MARK: The bar

  /// Its seven places. `name`: how wide the name of each is in the bar’s own letters, or 0 for all of them where there’s no room for one. `place` is anywhere from 0 to 6.
  static func slots(wide: Double, names: [Double], place: Double, edge: Double = 4) -> [RoomsSums.Slot] { RoomsSums.slots(wide: wide, names: names, place: place, edge: edge) }

  /// Six heights, 0 to 1, spread over any number of weeks, for the small picture of a race; and each’s phase.
  static func six(_ weeks: [FitsRace.Week]) -> [(high: Double, phase: FitsRace.Phase?)] {
    guard !weeks.isEmpty else { return [] }
    let most = max(1, weeks.map(\.minutes).max() ?? 1), count = min(6, weeks.count)
    return (0..<count).map { n in
      let at = count > 1 ? Int((Double(n) * Double(weeks.count - 1) / Double(count - 1)).rounded()) : 0
      return (weeks[at].minutes / most, weeks[at].phase)
    }
  }

  // MARK: The room there is

  /// How tall a picture is with the phone on its side: never so tall that there’s nowhere to swipe that isn’t it. `room` is all there is between the bar and the menu.
  static func tall(_ usual: Double, room: Double, isLow: Bool) -> Double { isLow ? max(120, min(usual, room - 60)) : usual }

  /// Whether a piece of glass has nothing of the bar or the menu over it, all of it. In the screen’s points.
  static func isClear(top: Double, foot: Double, bar: Double, menu: Double) -> Bool { top >= bar && foot <= menu }
}
