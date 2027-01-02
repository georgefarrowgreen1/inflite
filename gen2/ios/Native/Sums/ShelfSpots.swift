import Foundation

/// Where Search and + stand over Library, how far a page of it can be read down, and what its small pictures and Money’s line are worked out from, by itself so that it can be tested.
/// (A trip’s line, a note’s marks and the covers are in ShelfLines.swift)
enum ShelfSpots {
  typealias Spot = FitsSums.Spot

  // MARK: Search and +

  /// Over the menu’s right end; in the room the menu leaves as it draws in; in line, right of the orb, with the phone on its side; or not there.
  enum Place: Equatable { case gone, over, within, beside }

  /// The piece of glass, and how far it is from whatever’s beside it or under it.
  static let wide = 112.0, tall = 50.0, gap = 10.0
  /// The menu: as wide as it ever is, and as tall.
  static let menu = 460.0, high = 62.0

  /// `isThere`: this page has them, and nobody’s being listened to. `isSaid`: something’s being said in passing, which stands just where they do. `stays`: VoiceOver or Switch Control is on, or it’s in the largest words, where nothing’s ever taken away.
  static func place(isThere: Bool, isTucked: Bool, isAside: Bool, isSaid: Bool, stays: Bool) -> Place {
    guard isThere else { return .gone }
    if isAside { return .beside }
    if isTucked { return .within }
    return isSaid && !stays ? .gone : .over
  }
  /// The phone’s on its side, and there’s room for them right of the orb. `edge`: what the phone keeps for itself at that side.
  static func isAside(wide: Double, tall: Double, edge: Double) -> Bool { wide > tall && wide / 2 >= menu / 2 + gap + Self.wide + edge + 4 }
  /// How wide they are between the place they’re at and the orb. `menu`: from one side of it to the other.
  static func within(_ menu: Double) -> Double { max(wide, menu - (high + gap) * 2) }
  /// What’s in them there: how far in Search’s picture is, how far that is from its name, and how wide + is. Between the ends of the narrowest phone’s menu there’s only 136.
  static func inside(_ wide: Double) -> (lead: Double, gap: Double, add: Double) { wide < 160 ? (13, 6, 50) : (20, 10, 63) }
  /// How many at the start of what + offers are that page’s own, with a line after them: what’s before the first that All’s begins with.
  static func own(_ ids: [String]) -> Int { ids.firstIndex(of: "add:event") ?? 0 }

  /// A page that’s been read as far as `now`, and last turned round at `since`: whether the menu’s drawn in, and where to count from next (`Stage.reads`). It’s open for the first 40 and draws in after 48, on every page but one
  /// that has these over the menu, where it’s 12 for both.
  static func reads(to now: Double, since: Double, isTucked: Bool, hasTools: Bool) -> (since: Double, isTucked: Bool) {
    let far = now - since
    if now < (hasTools ? 12 : 40) || far < -36 { return (now, false) }
    if far > (hasTools ? 12 : 48) { return (now, true) }
    return (isTucked ? max(since, now) : min(since, now), isTucked)
  }

  /// How much more room there is at a page’s foot, so that what would lie under them can be read down by `slack` at least. `tall`: all that’s on it; `room`: what’s seen of it, which ends 12 over the menu. One that ends
  /// clear of them needs none.
  static func more(tall: Double, room: Double, foot: Double, slack: Double) -> Double {
    guard slack > 0, tall > room + 12 - (Self.tall + gap) - 14 else { return 0 }
    return max(0, room + slack - tall - foot)
  }

  // MARK: The small month

  struct Month: Equatable {
    var line: [Spot]
    /// Where the next bill’s ring is.
    var bill: Spot?
  }
  /// Set out in 38 by 36: every third day back from today, and the first. From near the end of the month there’d be no room for the ring after today, so all of it’s drawn in a little and the two never touch.
  static func month(parts: [Double], long: Int, last: Double?, bill: Double?) -> Month {
    let today = parts.count - 1, days = Double(max(2, long) - 1), end = Double(max(0, today)) / days * 35.5
    let by = bill != nil && end > 25.55 ? 25.55 / end : 1
    func down(_ part: Double) -> Double { 3 + (1 - RoomsSums.within(part)) * 29 }
    let line = parts.indices.filter { $0 == 0 || $0 > 1 && (today - $0) % 3 == 0 || $0 == today }.map { Spot(Double($0) / days * 35.5 * by, down(parts[$0])) }
    guard let bill, let first = parts.last else { return Month(line: line, bill: nil) }
    let from = Double(today) / days, part = from >= 1 ? 1 : RoomsSums.within((bill - from) / (1 - from)), to = last ?? first
    return Month(line: line, bill: Spot(ShelfLines.bill(bill, today: end * by), min(31, down(RoomsSums.between(first, to, part)))))
  }
  /// How far through the month the next bill is. One that’s late is due now, and one next month isn’t on this one’s line.
  static func next(_ bills: [RoomPurse.Bill], today: Double) -> Double? {
    if bills.contains(where: { $0.late == true }) { return today }
    return bills.compactMap(\.at).filter { $0 >= today }.min()
  }

  // MARK: Money’s line

  /// How tall it’s drawn, on Money and on All.
  static let large = 192.0, small = 100.0
  /// The one on All’s set out this much lower than it’s drawn, as `PurseSums` leaves more over a line than there’s room for there.
  static let lift = 8.0
  /// The month edge to edge. (`PurseSums` leaves 18 at its end and 26 at its foot, for the page it was made for: this one goes nearer to both)
  static func line(parts: [Double], long: Int, bills: [Double?], last: Double?, zero: Double?, wide: Double, isSmall: Bool, tall: Double = large) -> PurseSums {
    PurseSums(parts: parts, long: long, bills: bills, last: last, zero: zero, width: wide + PurseSums.end - 7, height: isSmall ? small + lift + 14 : tall + 14)
  }
  /// How far down the line is anywhere across: between two days on the bend it’s drawn with (`PurseLine`), and past today straight on.
  static func height(_ sums: PurseSums, at x: Double) -> Double {
    guard let first = sums.parts.first, let last = sums.parts.last else { return sums.y(0) }
    guard x > 0 else { return sums.y(first) }
    let now = sums.x(sums.today)
    if x >= now {
      guard sums.goesOn, let end = sums.last else { return sums.y(last) }
      return RoomsSums.between(sums.y(last), sums.y(end), RoomsSums.within((x - now) / max(1, sums.x(part: 1) - now)))
    }
    let day = min(sums.today - 1, max(0, Int(x / max(0.001, sums.x(1))))), a = sums.x(day), b = sums.x(day + 1), want = RoomsSums.within((x - a) / max(0.001, b - a))
    var low = 0.0, high = 1.0
    for _ in 0..<24 {
      let t = (low + high) / 2
      if 1.5 * t * (1 - t) + t * t * t < want { low = t } else { high = t }
    }
    let t = (low + high) / 2
    return RoomsSums.between(sums.y(sums.parts[day]), sums.y(sums.parts[day + 1]), 3 * (1 - t) * t * t + t * t * t)
  }

  /// The next thing on it, or the one before, for somebody who can’t slide: each day so far, and then the bills by their days. `from` nil: today.
  static func step(from: PurseSums.Spot?, on: Bool, _ sums: PurseSums) -> PurseSums.Spot {
    let from = from ?? .day(sums.today)
    let bills = sums.bills.enumerated().compactMap { n, at in at.map { (n, $0) } }.filter { sums.goesOn && sums.x(part: $0.1) > sums.x(sums.today) }.sorted { $0.1 < $1.1 }
    let all = sums.parts.indices.map { PurseSums.Spot.day($0) } + bills.map { PurseSums.Spot.bill($0.0) }
    guard let at = all.firstIndex(of: from) else { return .day(sums.today) }
    return all[min(all.count - 1, max(0, at + (on ? 1 : -1)))]
  }

  /// How far down a name goes at the end of a line that’s there: over it or under it, and never off the picture either way.
  static func beside(_ y: Double, isOver: Bool, tall: Double) -> Double { min(max(0, tall - 20), max(0, isOver ? y - 26 : y + 9)) }

  // MARK: A strip

  /// How wide each part of it is, with 4 between them: by how much of it each is, and never too little to be seen.
  static func parts(_ all: [Double], wide: Double) -> [Double] {
    let whole = max(0.001, all.reduce(0) { $0 + max(0, $1) }), room = wide - 4 * Double(all.count - 1)
    return all.map { max(3, room * max(0, $0) / whole) }
  }
  /// Which of them is under a finger.
  static func part(_ x: Double, parts all: [Double], wide: Double) -> Int? {
    guard !all.isEmpty, x.isFinite else { return nil }
    var end = 2.0
    for (n, its) in parts(all, wide: wide).enumerated() {
      end += its
      if x < end { return n }
      end += 4
    }
    return all.count - 1
  }

  // MARK: The faces

  typealias Faces = (first: Double, rest: Double, gap: Double)
  /// As `ShelfLines.faces` has them, drawn in where the phone’s too narrow for that and for how many are new at their right; and whether there’s room for that at all. `size`: how large its figures are.
  static func faces(_ count: Int, isQuiet: Bool, room: Double, new: Int, size: Double = 34) -> (first: Double, rest: Double, gap: Double, hasCount: Bool) {
    let its = ShelfLines.faces(count, isQuiet: isQuiet, room: room)
    if new > 0, let small = drawnIn(its, count, to: room - aside(new, size: size)) { return (small.first, small.rest, small.gap, true) }
    let small = drawnIn(its, count, to: room) ?? its
    return (small.first, small.rest, small.gap, false)
  }
  /// How much there has to be at their right for it: 12 clear of them, and then “new” or its figures, whichever’s wider.
  static func aside(_ new: Int, size: Double = 34) -> Double { 12 + max(28, Double(String(new).count) * 22) * size / 34 }
  /// The same faces in less room: what’s between them goes first, and then they’re smaller. None is ever less than can be pressed, and whoever’s waiting is still the largest. Nil: there’s no room for that.
  private static func drawnIn(_ its: Faces, _ count: Int, to room: Double) -> Faces? {
    let more = Double(max(0, count - 1)), over = its.first + more * (its.rest + its.gap) - room
    guard over > 0 else { return its }
    let least = count > 3 ? 4.0 : 8.0, spared = min(over, max(0, its.gap - least) * more), gap = more > 0 ? its.gap - spared / more : its.gap
    let all = its.first + more * its.rest, left = all - (over - spared), isEven = its.first == its.rest
    let rest = min(its.rest, max(44, its.rest * left / all)), first = left - more * rest
    guard left > 0, first >= (isEven ? 43.9 : 60) else { return nil }
    return (first, rest, gap)
  }

  // MARK: A trip that’s begun

  /// Where they are on the small one (`ShelfLines.road`): as far along the same stretch of it, so that it never has them travelling while the large one has them there.
  static func now(_ way: ShelfLines.Way, after: Int, part: Double) -> Spot? {
    guard let y = way.now(after: after, part: part) else { return nil }
    let road = ShelfLines.road(way), small = ShelfLines.Way(stops: [], turns: road)
    // (the turns it’s made of, each place they stay in as its two ends)
    var turns: [Spot] = []
    for turn in way.turns {
      if turns.count > 1, turns[turns.count - 1].x == turn.x, turns[turns.count - 2].x == turn.x { turns[turns.count - 1] = turn } else { turns.append(turn) }
    }
    var from = Spot(0, way.top), to = Spot(0, way.foot), a = road.first?.y ?? 0, b = road.last?.y ?? 0
    if turns.count == road.count, let n = turns.indices.dropFirst().first(where: { turns[$0].y >= y }) { (from, to, a, b) = (turns[n - 1], turns[n], road[n - 1].y, road[n].y) }
    let down = a + (b - a) * RoomsSums.within((y - from.y) / max(1, to.y - from.y))
    return Spot(small.side(at: down), down)
  }
}
