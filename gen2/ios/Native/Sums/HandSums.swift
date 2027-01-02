import Foundation

/// What a finger on a month of training, or on a session that’s being written, comes to (Parts/DeepMonthView.swift and DeepWriteView.swift), by itself so that it can be tested. In points, from the top left of what it’s drawn in.
enum HandSums {
  // MARK: - A month

  /// Which day that is: each week is `head` for its name and then `row` for its days.
  static func day(_ month: DeepMonthPart, x: Double, y: Double, wide: Double, head: Double, row: Double) -> DeepMonthPart.Day? {
    let week = Int((y / (head + row)).rounded(.down)), day = Int((x / max(1, wide) * 7).rounded(.down))
    guard y >= 0, month.weeks.indices.contains(week), month.weeks[week].days.indices.contains(day) else { return nil }
    return month.weeks[week].days[day]
  }
  /// The week and the day of it, for where it’s drawn.
  static func place(_ month: DeepMonthPart, of day: String) -> (week: Int, day: Int)? {
    for (w, week) in month.weeks.enumerated() { if let d = week.days.firstIndex(where: { $0.day == day }) { return (w, d) } }
    return nil
  }
  /// Whether what’s carried from one can be put down on the other.
  static func lands(_ from: DeepMonthPart.Day, _ to: DeepMonthPart.Day?) -> Bool {
    guard let to, from.carry != nil else { return false }
    return to.past != true && to.day != from.day
  }
  /// What’s said as it’s over a day, and whether there’s something in the way.
  static func over(_ from: DeepMonthPart.Day, _ to: DeepMonthPart.Day) -> (says: String, clash: String?) { (to.name, from.meets?[to.day]) }
  /// Where it could go, for whoever’s listening: the soonest first, and no more than there’s patience for.
  static func places(_ month: DeepMonthPart, from: DeepMonthPart.Day, most: Int = 10) -> [DeepMonthPart.Day] {
    Array(month.weeks.flatMap(\.days).filter { lands(from, $0) }.prefix(most))
  }

  // MARK: - A session that’s being written

  /// A step, drawn: from where, how wide, and how high at each end, 0 to 1.
  struct Block: Equatable {
    var id: String
    var x: Double
    var wide: Double
    var from: Double
    var to: Double
    var ink: Double?
  }
  /// Points to a minute. Room’s left after it all for the + and for making it longer.
  static func scale(_ part: DeepWritePart, _ items: [DeepWritePart.Item], wide: Double) -> Double {
    let all = items.reduce(0.0) { $0 + mins(part, $1) }
    return all > 0 ? max(1, wide) / all : 1
  }
  static func mins(_ part: DeepWritePart, _ item: DeepWritePart.Item) -> Double {
    let all = part.lengths(item)
    return all.indices.contains(item.length) ? all[item.length].mins : 0
  }
  static func blocks(_ part: DeepWritePart, _ items: [DeepWritePart.Item], scale: Double) -> [Block] {
    var x = 0.0
    return items.map { item in
      let wide = mins(part, item) * scale, from = part.levels[item.from], to = part.levels[item.to ?? item.from]
      defer { x += wide }
      // (between two colours it’s the harder of them, as anybody would say of it)
      return Block(id: item.id, x: x, wide: wide, from: from.high, to: to.high, ink: item.from >= item.to ?? item.from ? from.ink : to.ink)
    }
  }
  /// Which one a finger’s on, or the nearest to it.
  static func near(_ x: Double, _ blocks: [Block]) -> Int? {
    guard !blocks.isEmpty else { return nil }
    return blocks.firstIndex { x < $0.x + $0.wide } ?? blocks.count - 1
  }

  enum Grip: Equatable { case edge, top, along }
  /// What a finger that’s gone down there has hold of. The one that’s picked has an edge and a top; anywhere else it only goes along.
  static func grip(_ x: Double, _ blocks: [Block], picked: Int?) -> Grip {
    guard let picked, blocks.indices.contains(picked) else { return .along }
    let its = blocks[picked], end = its.x + its.wide
    // (a narrow one’s top has half of it still, and no less than a finger on either side)
    let edge = min(22.0, max(10, its.wide / 2))
    if x > end - edge, x < end + 22 { return .edge }
    let spare = max(0, (44 - its.wide) / 2)
    return x > its.x - spare && x <= end ? .top : .along
  }
  /// How long it is once its edge has gone so far. The same step may be there several times before this one, and each of them has grown by then.
  static func length(_ part: DeepWritePart, _ item: DeepWritePart.Item, by far: Double, scale: Double, times: Int) -> Int {
    let all = part.lengths(item), want = mins(part, item) + far / max(0.001, scale) / Double(max(1, times))
    return all.indices.min { abs(all[$0].mins - want) < abs(all[$1].mins - want) } ?? item.length
  }
  /// How many of it there are up to and with that one.
  static func times(_ items: [DeepWritePart.Item], upTo n: Int) -> Int { items.prefix(n + 1).filter { $0.id == items[n].id }.count }
  /// How hard it is once its top has gone so far up, 0 to 1 of the picture: both its ends together, as far as the first of them can go.
  static func level(_ part: DeepWritePart, _ item: DeepWritePart.Item, by far: Double) -> (from: Int, to: Int?) {
    guard part.levels.indices.contains(item.from) else { return (item.from, item.to) }
    let want = part.levels[item.from].high + far
    let at = part.levels.indices.min { abs(part.levels[$0].high - want) < abs(part.levels[$1].high - want) } ?? item.from
    return level(part, item, steps: at - item.from)
  }
  static func level(_ part: DeepWritePart, _ item: DeepWritePart.Item, steps: Int) -> (from: Int, to: Int?) {
    let low = min(item.from, item.to ?? item.from), high = max(item.from, item.to ?? item.from)
    let by = min(part.levels.count - 1 - high, max(-low, steps))
    return (item.from + by, item.to.map { $0 + by })
  }
  /// The step as it’s now, everywhere it’s in.
  static func put(_ item: DeepWritePart.Item, in items: [DeepWritePart.Item]) -> [DeepWritePart.Item] { items.map { $0.id == item.id ? item : $0 } }
  /// What’s told of it.
  static func told(_ item: DeepWritePart.Item) -> String { "set:\(item.id):\(item.length):\(item.from):\(item.to ?? item.from)" }
  /// Each step once, for a list of them, with how many times it’s done.
  static func each(_ items: [DeepWritePart.Item]) -> [(item: DeepWritePart.Item, times: Int)] {
    var all: [(item: DeepWritePart.Item, times: Int)] = []
    for item in items { if let n = all.firstIndex(where: { $0.item.id == item.id }) { all[n].times += 1 } else { all.append((item, 1)) } }
    return all
  }
  static func lengthSaid(_ part: DeepWritePart, _ item: DeepWritePart.Item) -> String {
    let all = part.lengths(item)
    return all.indices.contains(item.length) ? all[item.length].label : ""
  }
  /// “75%, 184 W”, or from one to the other.
  static func levelSaid(_ part: DeepWritePart, _ item: DeepWritePart.Item) -> String {
    func one(_ n: Int) -> String {
      guard part.levels.indices.contains(n) else { return "" }
      return part.levels[n].text ?? part.levels[n].label
    }
    guard let to = item.to, to != item.from else { return one(item.from) }
    return "\(one(item.from)) to \(one(to))"
  }
}
