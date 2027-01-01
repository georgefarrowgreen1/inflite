import Foundation

/// Where things are on the bar Fitness and Library share, and on Fitness’s arc, its nights and its week, worked out by itself so that it can be tested. In points, from the top left corner of what they’re drawn in.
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
  /// How much of it that is, the other way about.
  static func part(_ angle: Double) -> Double { RoomsSums.within((angle / turn + 1) / 2) }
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

  /// A piece on its way between the whole arc and coming apart. What’s behind it, what’s lit, and where on the scale of colour that begins and ends while it’s still one.
  struct Part: Equatable {
    var from: Double
    var to: Double
    var litFrom: Double
    var litTo: Double
    var hues: (Double, Double)
    static func == (a: Part, b: Part) -> Bool { a.from == b.from && a.to == b.to && a.litFrom == b.litFrom && a.litTo == b.litTo && a.hues == b.hues }
  }
  /// `apart` 0: one arc, filled as far as `at`, each piece of that as long as what it gave. 1: `pieces`. With nothing it’s made of it’s only ever the one.
  static func arc(_ at: Double, _ items: [(got: Double, of: Double)], apart: Double) -> [Part] {
    let end = RoomsSums.within(at), got = items.reduce(0) { $0 + max(0, $1.got) }, most = items.reduce(0) { $0 + max(0, $1.of) }, set = pieces(items)
    guard apart > 0, got > 0, most > 0, set.count == items.count else { return [Part(from: -turn, to: turn, litFrom: -turn, litTo: angle(end), hues: (0, end))] }
    var a = 0.0, b = 0.0
    return zip(items, set).map { item, piece in
      let lit = (a, a + end * max(0, item.got) / got), behind = (b, b + max(0, item.of) / most)
      a = lit.1
      b = behind.1
      func between(_ x: Double, _ y: Double) -> Double { RoomsSums.between(angle(x), y, apart) }
      return Part(from: between(behind.0, piece.from), to: between(behind.1, piece.to), litFrom: between(lit.0, piece.from), litTo: between(lit.1, piece.filled), hues: lit)
    }
  }

  // MARK: Nights

  /// Where each is, in a row of so many: the last has room for its ring. Nil: that night isn’t known.
  static func nights(_ dots: [Double?], wide: Double, tall: Double) -> [Spot?] {
    let step = dots.count > 1 ? (wide - 14) / Double(dots.count - 1) : 0
    return dots.enumerated().map { n, dot in dot.map { Spot(dots.count > 1 ? 6 + Double(n) * step : wide - 8, up($0, tall)) } }
  }
  /// What’s usual, as a band behind them: its top, and how tall. Never so thin that it can’t be seen.
  static func usual(_ low: Double, _ high: Double, tall: Double) -> (top: Double, tall: Double) {
    let top = up(max(low, high), tall), foot = up(min(low, high), tall), high = max(8, foot - top)
    return ((top + foot - high) / 2, high)
  }
  /// (a little further apart than all of its height, so that one that’s out of the usual is seen to be)
  private static func up(_ part: Double, _ tall: Double) -> Double { tall / 2 - (RoomsSums.within(part) - 0.5) * tall * 1.18 }

  // MARK: The week

  /// What a day has in it, from the foot up: each stretch, and whether it’s still to come. One already done with another to come has both.
  enum Sort { case easy, hard, plain }
  static func stretches(_ day: FitsWeek.Day) -> [(sort: Sort, minutes: Double, isAhead: Bool)] {
    [(day.was, false), (day.ahead, true)].flatMap { long, isAhead -> [(sort: Sort, minutes: Double, isAhead: Bool)] in
      guard let long else { return [] }
      return [(.easy, long.easy, isAhead), (.hard, long.hard, isAhead), (.plain, long.plain, isAhead)]
    }
    .filter { $0.minutes > 0 }
  }
  /// Points to a minute: 1.38, or fewer where the longest day would be taller than there’s room for.
  static func scale(_ days: [FitsWeek.Day], tall: Double, most: Double = 1.38, gap: Double = 0) -> Double {
    days.map { stretches($0) }.reduce(most) { least, its in
      let long = its.reduce(0) { $0 + $1.minutes }
      return long > 0 ? min(least, max(1, tall - gap * Double(its.count - 1)) / long) : least
    }
  }
  struct Bar: Equatable {
    var day: Int
    var top: Double
    var tall: Double
    /// Nil: nothing that day, and it’s only the small mark of a rest.
    var sort: Sort?
    /// Paler. What’s to come today isn’t: it’s today’s.
    var isPale = false
  }
  /// Seven bars from one foot, each in as many pieces as the day has. A rest’s mark is `rest` tall, and never more than half as tall as the shortest day that has something: it’s a mark, and not a short session.
  static func bars(_ days: [FitsWeek.Day], tall: Double, most: Double = 1.38, gap: Double = 3, rest: Double = 20) -> [Bar] {
    let scale = scale(days, tall: tall, most: most, gap: gap), all = days.map { stretches($0).map { max(2, $0.minutes * scale) } }.filter { !$0.isEmpty }
    let rest = max(2, min(rest, (all.map { $0.reduce(0, +) + gap * Double($0.count - 1) }.min() ?? .infinity) / 2))
    return days.enumerated().flatMap { n, day -> [Bar] in
      let its = stretches(day)
      guard !its.isEmpty else { return [Bar(day: n, top: tall - rest, tall: rest, sort: nil)] }
      var foot = tall
      return its.map { one in
        let high = max(2, one.minutes * scale), bar = Bar(day: n, top: foot - high, tall: high, sort: one.sort, isPale: one.isAhead && day.today != true)
        foot -= high + gap
        return bar
      }
    }
  }
  /// The middle of a day.
  static func day(_ at: Int, wide: Double) -> Double { wide / 7 * (Double(at) + 0.5) }
  /// Where the glass on a day begins, whose time has its middle at `time`: 10 down, or as much higher as keeps the time on the longest day inside its round top.
  static func glass(over time: Double?) -> Double { min(10, (time ?? .infinity) - 17) }
  /// Which day’s under a finger.
  static func day(under x: Double, wide: Double) -> Int? { PlanSums.under(x, wide: wide, count: 7) }

  // MARK: The bar

  /// How wide the one that’s open is, and on how narrow a phone no name fits.
  static let openWide = 98.0, narrow = 360.0
  /// How much wider than the rest the one that’s open is: as much as makes it 98, or nothing where its name isn’t in the bar. `count`: how many there are, five to seven; Fitness has seven.
  static func names(wide: Double, isNamed: Bool, edge: Double = 4, count: Int = 7) -> [Double] {
    let all = Double(count), room = wide - edge * 2
    return (0..<max(0, count)).map { _ in isNamed && count > 1 ? max(0, (openWide * all - room) / (all - 1)) : 0 }
  }
  /// Its places. `names`: how much wider each is when it’s open. `place` is anywhere from the first, 0, to the last.
  static func slots(wide: Double, names: [Double], place: Double, edge: Double = 4) -> [RoomsSums.Slot] { RoomsSums.slots(wide: wide, names: names, place: place, edge: edge) }
  /// Where along it a finger is, 0 to the last and anywhere between two.
  static func place(_ x: Double, wide: Double, edge: Double = 4, count: Int = 7) -> Double {
    let step = (wide - edge * 2) / Double(max(1, count))
    guard step > 0, x.isFinite else { return 0 }
    return min(Double(count - 1), max(0, (x - edge) / step - 0.5))
  }

  /// Six heights, 0 to 1, spread over any number of weeks, for the small picture of a race; and each’s phase.
  static func six(_ weeks: [FitsRace.Week]) -> [(high: Double, phase: FitsRace.Phase?)] {
    guard !weeks.isEmpty else { return [] }
    let most = max(1, weeks.map(\.minutes).max() ?? 1), count = min(6, weeks.count)
    return (0..<count).map { n in
      let at = count > 1 ? Int((Double(n) * Double(weeks.count - 1) / Double(count - 1)).rounded()) : 0
      return (weeks[at].minutes / most, weeks[at].phase)
    }
  }
  /// Places so far apart that there are about so many, with the first and the last always among them: an outline a thumbnail across needs no more.
  static func few(_ count: Int, most: Int) -> [Int] {
    guard count > most, most > 1 else { return Array(0..<max(0, count)) }
    return (0..<most).map { Int((Double($0) * Double(count - 1) / Double(most - 1)).rounded()) }
  }

  // MARK: Turning

  /// Where a swipe ends: on past .36 of the width, a throw counted, and nowhere where there’s no page that way. `at` 0 to the last.
  static func turned(_ x: Double, at: Int, wide: Double, count: Int = 7) -> Int {
    guard abs(x) > wide * 0.36 else { return at }
    return min(count - 1, max(0, at + (x < 0 ? 1 : -1)))
  }
  /// How far the page goes with a finger: all the way with it, never on past the next, and only giving a little where there’s none that way.
  static func slid(_ x: Double, at: Int, step: Double, count: Int = 7) -> Double {
    if x > 0 ? at == 0 : at == count - 1 { return RoomsSums.gives(x) }
    return min(step, max(-step, x))
  }

  // MARK: The room there is

  /// How tall a picture is with the phone on its side: never so tall that there’s nowhere to swipe that isn’t it. `room` is all there is between the bar and the menu.
  static func tall(_ usual: Double, room: Double, isLow: Bool, least: Double = 120) -> Double { isLow ? max(least, min(usual, room - 60)) : usual }
  /// The same for the lines on Shape. The figures over them and the day under them are 112 of the room, and swiped like the rest of the page.
  static func lines(room: Double, isLow: Bool) -> Double { isLow ? max(120, min(214, room - 112)) : 214 }

  /// Whether a piece of glass has nothing of the bar or the menu over it, all of it. In the screen’s points.
  static func isClear(top: Double, foot: Double, bar: Double, menu: Double) -> Bool { top >= bar && foot <= menu }
}
