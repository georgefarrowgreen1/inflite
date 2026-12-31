import Foundation

/// What Ask’s answers are laid out by: the day’s arc, a line through points, bars, words that come where they’ll stay, and what a finger on the orb means.
/// Pure, and tested.
enum MindSums {
  /// What’s behind a page: the lake, plain dark, a sky of its own, the map or the photograph.
  enum Ground: Equatable {
    enum Sky: Equatable { case dusk, day, night, red }
    case lake, plain, sky(Sky), map, photo
  }
  /// `isLake`: the page is over the lake where nothing on it has a ground of its own.
  static func ground(_ mind: MindPart, isLake: Bool) -> Ground {
    switch mind.picture {
    case .line: return .sky(.day)
    // (a season with its race at the end is the evening before it; how it’s been going is broad day)
    case .bars(let p): return .sky(p.flag == true ? .dusk : .day)
    case .climb: return .sky(.night)
    case .effort: return .sky(.red)
    case .ways: return .map
    case .photo: return .photo
    case .day, .swap, nil: return isLake ? .lake : .plain
    }
  }
  /// The words are under the picture, and not over it.
  static func isUnder(_ ground: Ground) -> Bool { ground == .map || ground == .photo }

  /// As near where they’d be as they can be with `least` between them, moved as little in all as can be. Heavier ones move less. In order, and between 0 and `wide`.
  static func apart(_ places: [Double], weights: [Double], least: Double, wide: Double) -> [Double] {
    guard !places.isEmpty else { return [] }
    let least = min(least, places.count > 1 ? wide / Double(places.count - 1) : least)
    var pools: [(sum: Double, weight: Double, count: Int)] = []
    for (i, place) in places.enumerated() {
      let w = max(0.001, i < weights.count ? weights[i] : 1)
      pools.append(((place - Double(i) * least) * w, w, 1))
      while pools.count > 1, pools[pools.count - 2].sum / pools[pools.count - 2].weight >= pools[pools.count - 1].sum / pools[pools.count - 1].weight {
        let end = pools.removeLast()
        pools[pools.count - 1].sum += end.sum
        pools[pools.count - 1].weight += end.weight
        pools[pools.count - 1].count += end.count
      }
    }
    let end = max(0, wide - Double(places.count - 1) * least)
    let starts = pools.flatMap { Array(repeating: min(end, max(0, $0.sum / $0.weight)), count: $0.count) }
    return starts.enumerated().map { $1 + Double($0) * least }
  }

  /// Where the words on a hill’s parts go, by their top left. Each ends just before its own part’s under it (`ends`, which is on the hill), and stays there where there’s room. One
  /// that would begin off the side of the page begins near its edge instead, and as it’s then over more of the hill it’s lifted clear of it, and of the words that were there. `hill`: how far
  /// down it is at each place across. Nothing goes over `top`.
  static func labels(_ ends: [(x: Double, y: Double)], sizes: [(wide: Double, high: Double)], top: Double, hill: (Double) -> Double) -> [(x: Double, y: Double)] {
    let side = 16.0, clear = 7.0, home = zip(ends, sizes).map { (x: $0.x - 10 - $1.wide, y: max(top, $0.y - 23 - $1.high / 2)) }
    var out = home
    for (n, one) in home.enumerated() where one.x < 0 {
      let size = sizes[n], over = stride(from: side, through: side + size.wide, by: 4).map(hill).min() ?? ends[n].y
      var y = min(one.y, over - clear - size.high)
      // (its words end further on now, and there may be others there already)
      let others = home.indices.filter { $0 != n && home[$0].x >= 0 && home[$0].x < side + size.wide + 8 }.map { (from: home[$0].y, to: home[$0].y + sizes[$0].high) }
      for other in others.sorted(by: { $0.to > $1.to }) where y < other.to + 2 && y + size.high + 2 > other.from { y = other.from - 2 - size.high }
      out[n] = (side, max(top, y))
    }
    return out
  }

  /// Bars side by side: where each begins, and how wide they are. `flag` leaves room for one at the end.
  static func bars(_ count: Int, wide: Double, flag: Bool) -> (starts: [Double], wide: Double) {
    guard count > 0, wide > 0 else { return ([], 0) }
    let each = min(34, wide / (Double(count) + (flag ? 1.2 : 0))), bar = max(1, each * (count > 40 ? 0.62 : 0.7))
    let left = max(0, (wide - each * (Double(count) + (flag ? 1.2 : 0))) / 2)
    return ((0..<count).map { left + Double($0) * each + (each - bar) / 2 }, bar)
  }

  /// The parts of a session side by side with a gap between, all of them as wide as there’s room for.
  static func pieces(_ wides: [Double], wide: Double, gap: Double) -> [(x: Double, wide: Double)] {
    let its = wides.map { max(0, $0.isFinite ? $0 : 0) }, all = its.reduce(0, +)
    guard all > 0 else { return [] }
    let room = max(1, wide - gap * Double(its.count - 1))
    var x = 0.0
    return its.map { one in
      let w = max(2, one / all * room)
      defer { x += w + gap }
      return (x, w)
    }
  }

  static func within(_ n: Double) -> Double { n.isFinite ? min(1, max(0, n)) : 0 }

  /// A place along something that’s said as a part of it, 0 to 1, or as which of its points it is, as 0 to 1. `all` are the places said together: any past 1 means that all of them are points.
  static func along(_ place: Double, of count: Int, among all: [Double]) -> Double {
    guard place.isFinite else { return 0 }
    return all.contains { $0 > 1 } ? within(place / Double(max(1, count - 1))) : within(place)
  }

  /// Which of the blocks is still being written: the last of its own. What was found is under them from the start, and stays as it is.
  static func written(_ blocks: [MindBlock]) -> String? { blocks.last { $0.id != "finds" }?.id }

  /// The figure to write large, if it’s one. A title that’s only begun can look like a figure and turn out to be a sentence (“20” of “20 to 23 May”), so while it’s written only what’s said to be one is.
  static func big(figure: String?, title: String?, writing: Bool) -> String? {
    if let figure, !figure.isEmpty { return figure }
    guard !writing, let title, isFigure(title) else { return nil }
    return title
  }

  /// How wide one of a table’s columns may be at most: more for larger letters, and never more than the page.
  static func widest(letter: Double, room: Double) -> Double { min(max(1, room), max(230, letter * 14)) }

  /// An answer that’s a figure and nothing else, which is written as large as one: £1,960, 58 km.
  static func isFigure(_ title: String) -> Bool {
    let its = title.trimmingCharacters(in: .whitespaces)
    return its.count <= 9 && its.contains(where: \.isNumber) && its.filter(\.isLetter).count <= 3
  }

  /// How wide each of a table’s columns is, by its longest words, for letters so wide. Where there’s room over, the first has it: what each row’s about.
  static func columns(_ heads: [String], _ rows: [[String]], letter: Double, most: Double, gap: Double, room: Double) -> (wides: [Double], fits: Bool) {
    let count = max(heads.count, rows.map(\.count).max() ?? 0)
    guard count > 0 else { return ([], true) }
    var wides = (0..<count).map { n in
      let longest = ([n < heads.count ? heads[n] : ""] + rows.map { n < $0.count ? $0[n] : "" }).map(\.count).max() ?? 0
      // (a few letters can all be wide ones, as in “11 km”; over a long line it evens out)
      return min(most, max(letter * 3, Double(longest) * letter + (longest <= 6 ? 6 : 2)))
    }
    let all = wides.reduce(0, +) + gap * Double(count - 1)
    if all < room { wides[0] += room - all }
    return (wides, all <= room)
  }
  /// A column of figures, which line up at their ends.
  static func isFigures(_ rows: [[String]], _ column: Int) -> Bool {
    let its = rows.compactMap { column < $0.count ? $0[column] : nil }.filter { !$0.isEmpty }
    return column > 0 && !its.isEmpty && its.allSatisfy { $0.contains(where: \.isNumber) && $0.filter(\.isLetter).count <= 3 }
  }

  /// What of a map to show for something so wide and high on it to be clear of what’s over its top and its foot: where that begins, and how large it is.
  static func seen(x: Double, y: Double, wide: Double, high: Double, in room: (wide: Double, high: Double), side: Double, top: Double, foot: Double) -> (x: Double, y: Double, wide: Double, high: Double) {
    let across = max(1, room.wide - side * 2), down = max(1, room.high - top - foot), scale = max(wide / across, high / down, 1)
    let w = room.wide * scale, h = room.high * scale
    return (x + wide / 2 - w / 2, y + high / 2 - (top + down / 2) * scale, w, h)
  }

  /// How far under one block the next begins. A question and what’s said about it are one thing.
  static func gap(_ above: MindBlock.What, _ below: MindBlock.What) -> Double {
    switch (above, below) {
    case (.words(let a), .words(let b)): return a.large == true ? 6 : b.large == true ? 24 : 14
    case (.rows, .rows): return 0
    case (.source, .source): return 28
    case (.blocks, .figures): return 22
    default: return 26
    }
  }
}

/// What’s where the menu is on other pages.
enum MindFoot: Equatable {
  /// The four places, as anywhere: there’s nothing on the page to say about it yet.
  case places
  case hears
  /// What it’s doing, and what’s pressed to stop it.
  case busy(String, press: String?)
  /// Something they might say next, which is said for them.
  case next(String, press: String)
  /// Only a way to put it back, beside the button that keeps it.
  case drop(String)
  /// Nothing to press but somewhere to ask something else.
  case asks

  static func of(_ mind: MindPart?, hears: Bool) -> MindFoot {
    if hears { return .hears }
    guard let mind, mind.state != .ready else { return .places }
    if mind.pill.keep != nil { return mind.pill.drop.map { .drop($0) } ?? .asks }
    if mind.pill.busy == true || mind.state == .look { return .busy(mind.pill.words ?? "Having a look", press: mind.pill.press) }
    if let words = mind.pill.words, let press = mind.pill.press { return .next(words, press: press) }
    return .asks
  }
  /// It’s as small as one button, and what keeps it has the rest of the room.
  static func isSmall(_ foot: MindFoot, keeps: Bool) -> Bool { keeps && foot != .hears && foot != .places }
}

extension MindPart {
  /// It has a ground of its own, so the lake behind it needn’t be drawn.
  var hidesLake: Bool { MindSums.ground(self, isLake: true) != .lake }
}

/// The day by the sun, from early morning until it’s late: where along it an hour is, and how far down from its top.
struct MindArc: Equatable {
  let first: Double
  let last: Double
  let noon: Double
  let wide: Double
  let rise: Double
  private let lowest: Double

  init(hours: [Double], up: Double, down: Double, wide: Double, rise: Double) {
    let real = hours.filter(\.isFinite), from = min(5.25, (real.min() ?? 24) - 1), to = max(21.25, (real.max() ?? 0) + 1.25)
    first = max(0, from)
    last = min(30, to)
    noon = up.isFinite && down.isFinite && down > up ? min(15, max(10, (up + down) / 2)) : 12.7
    self.wide = wide
    self.rise = rise
    let middle = noon, half = Double.pi / (last - first)
    lowest = max(0.001, max(1 - cos((first - middle) * half), 1 - cos((last - middle) * half)))
  }

  private func held(_ hour: Double) -> Double { min(last, max(first, hour.isFinite ? hour : first)) }
  func x(_ hour: Double) -> Double { wide * (held(hour) - first) / (last - first) }
  func y(_ hour: Double) -> Double { rise * (1 - cos((held(hour) - noon) * .pi / (last - first))) / lowest }
  func hour(x: Double) -> Double { first + min(1, max(0, x / max(1, wide))) * (last - first) }

  struct Place: Equatable {
    /// The pin’s own key.
    var key: String
    /// The hour it’s drawn at, which may be a little either side of its own for there to be room.
    var hour: Double
  }
  /// Where each is drawn. Those that are lit stay as near their own time as they can, and the others make room for them. The ring where something was only marks a place.
  func places(_ pins: [MindPin], apart: Double = 40, most: Int = 9) -> [Place] {
    let sorted = pins.filter { $0.kind != .was }.sorted { $0.at == $1.at ? $0.key < $1.key : $0.at < $1.at }
    // (with too many to see, those it’s about stay)
    let spare = max(0, most - sorted.filter(\.isLit).count), plain = Set(sorted.filter { !$0.isLit }.prefix(spare).map(\.key))
    let kept = sorted.filter { $0.isLit || plain.contains($0.key) }
    let xs = MindSums.apart(kept.map { x($0.at) }, weights: kept.map { $0.isLit ? 6 : 1 }, least: apart, wide: wide)
    return zip(kept, xs).map { Place(key: $0.key, hour: hour(x: $1)) } + pins.filter { $0.kind == .was }.map { Place(key: $0.key, hour: held($0.at)) }
  }

  /// Where words that belong to part of the day go, over the line and clear of every pin and its time: near where they’d be with nothing there, then further along that part, then higher, and with no room there, a little either side of it.
  func words(from: Double, to: Double, size: (wide: Double, tall: Double), pins: [MindPin], room: Double = 72) -> (x: Double, y: Double) {
    let a = held(min(from, to)), b = held(max(from, to)), hours = Dictionary(places(pins).map { ($0.key, $0.hour) }, uniquingKeysWith: { one, _ in one })
    let taken: [(left: Double, right: Double, top: Double, foot: Double)] = pins.flatMap { pin -> [(left: Double, right: Double, top: Double, foot: Double)] in
      guard let hour = hours[pin.key] else { return [] }
      let half: Double = pin.isLit ? 25 : 18, across = x(hour), down = y(hour) - (pin.kind == .found ? 14 : 0)
      let disc = (left: across - half, right: across + half, top: down - half, foot: down + half)
      return pin.kind == .found ? [disc, (left: across - 28, right: across + 28, top: down - 46, foot: down)] : [disc]
    }
    func spot(_ hour: Double, _ up: Double) -> (x: Double, y: Double) {
      let half = size.wide / 2
      return (min(max(half, wide - half), max(half, x(hour) + 8)), max(size.tall / 2 - room, y(hour) - up))
    }
    func isClear(_ at: (x: Double, y: Double)) -> Bool {
      let left = at.x - size.wide / 2, right = at.x + size.wide / 2, top = at.y - size.tall / 2, foot = at.y + size.tall / 2
      return !taken.contains { $0.left < right && $0.right > left && $0.top < foot && $0.foot > top }
    }
    let usual = a + (b - a) * 0.38, inside = [0.38, 0.5, 0.26, 0.62, 0.14, 0.74, 0.02, 0.86, 1].map { a + (b - a) * $0 }
    let beside = [0.75, 1.5, 2.25, 3, 4].flatMap { [b + $0, a - $0] }
    for hours in [inside, beside] {
      for up in [28.0, 40, 54, 70] {
        for hour in hours {
          let at = spot(hour, up)
          if isClear(at) { return at }
        }
      }
    }
    return spot(usual, 28)
  }

  /// Where a pin that moves sets out from: its own ring, or where the last picture had it.
  static func from(_ pin: MindPin, among pins: [MindPin], last: [String: Double]) -> Double {
    if let had = last[pin.key] { return had }
    return pin.kind == .new ? pins.first { $0.kind == .was && $0.id == pin.id }?.at ?? pin.at : pin.at
  }

  /// The way from one hour to another as points along it, for a line that’s drawn on it.
  func way(from: Double, to: Double, step: Double = 0.12) -> [(x: Double, y: Double)] {
    let a = held(min(from, to)), b = held(max(from, to))
    guard b > a else { return [] }
    let count = max(1, Int(((b - a) / step).rounded(.up)))
    return (0...count).map { n in
      let hour = a + (b - a) * Double(n) / Double(count)
      return (x(hour), y(hour))
    }
  }
}

/// A smooth line through points that never goes over or under them: a hill that’s level stays level.
struct MindCurve: Equatable {
  let values: [Double]
  private let slopes: [Double]

  init(_ values: [Double]) {
    let v = values.map(MindSums.within)
    self.values = v
    guard v.count > 1 else {
      slopes = v.map { _ in 0 }
      return
    }
    let steps = zip(v, v.dropFirst()).map { $1 - $0 }
    slopes = v.indices.map { i in
      if i == 0 { return steps[0] }
      if i == v.count - 1 { return steps[i - 1] }
      let a = steps[i - 1], b = steps[i]
      return a * b <= 0 ? 0 : 2 * a * b / (a + b)
    }
  }

  /// `x` from 0 to 1 along it.
  func at(_ x: Double) -> Double {
    guard values.count > 1 else { return values.first ?? 0 }
    return at(place: MindSums.within(x) * Double(values.count - 1))
  }
  /// The same by which of the points it’s at, and part of the way to the next.
  func at(place: Double) -> Double {
    guard values.count > 1 else { return values.first ?? 0 }
    let p = min(Double(values.count - 1), max(0, place)), i = min(values.count - 2, Int(p)), t = p - Double(i)
    let t2 = t * t, t3 = t2 * t
    let a = (2 * t3 - 3 * t2 + 1) * values[i], b = (t3 - 2 * t2 + t) * slopes[i], c = (3 * t2 - 2 * t3) * values[i + 1], d = (t3 - t2) * slopes[i + 1]
    return MindSums.within(a + b + c + d)
  }
  /// Which of the points, as 0 to 1 along it.
  func part(_ place: Double) -> Double { values.count > 1 ? MindSums.within(place / Double(values.count - 1)) : 0 }
}

/// A heart that’s only known now and then: each stretch that is, by which of the places it begins at.
enum MindBeats {
  static func runs(_ values: [Double?]) -> [(from: Int, values: [Double])] {
    var runs: [(from: Int, values: [Double])] = []
    var open = false
    for (i, value) in values.enumerated() {
      guard let value, value.isFinite else {
        open = false
        continue
      }
      if open { runs[runs.count - 1].values.append(value) } else { runs.append((i, [value])) }
      open = true
    }
    return runs
  }
  /// Drawn over the bars and not across them: the lowest of it is 0.34 of the way up, and the highest nearly at the top. One that hardly changes stays level.
  static func raised(_ values: [Double?]) -> [Double?] {
    let its = values.compactMap { $0 }.filter(\.isFinite)
    guard let low = its.min(), let high = its.max() else { return values }
    let over = max(high - low, 0.12), middle = (high + low) / 2
    return values.map { value in
      guard let value, value.isFinite else { return nil }
      return 0.65 + (value - middle) / over * 0.62
    }
  }
  /// The top of the line about there, for its figure to be over: the highest within a twelfth of it on either side.
  static func top(_ values: [Double?], _ place: Double) -> Int? {
    let at = Int(place.rounded()), far = max(1, values.count / 12)
    let near = values.indices.filter { abs($0 - at) <= far && values[$0]?.isFinite == true }
    return near.max { a, b in
      let one = values[a] ?? 0, other = values[b] ?? 0
      return one == other ? abs(a - at) > abs(b - at) : one < other
    }
  }
  /// How high it is there, or as near there as it’s known.
  static func near(_ values: [Double?], _ place: Double) -> Double? {
    let at = Int(place.rounded())
    return values.indices.filter { values[$0]?.isFinite == true }.min { abs($0 - at) < abs($1 - at) }.flatMap { values[$0] }
  }
}

/// Words as they’re written. Each is there once it’s whole, so that none is ever moved: a word that’s still growing could have to go down a line.
struct MindWord: Equatable, Identifiable {
  let nth: Int
  let text: String
  /// How many lines were begun before it: none on the same line, one for a new line, more for a new paragraph.
  let breaks: Int
  // (one that’s changed since is another, which comes as the old one goes)
  var id: String { "\(nth) \(text)" }

  static func split(_ text: String, writing: Bool = false) -> [MindWord] {
    var words: [MindWord] = [], word = "", breaks = 0
    func put() {
      guard !word.isEmpty else { return }
      words.append(MindWord(nth: words.count, text: word, breaks: words.isEmpty ? 0 : breaks))
      word = ""
      breaks = 0
    }
    for letter in text {
      if letter.isNewline {
        put()
        breaks += 1
      } else if letter == " " || letter == "\t" { put() } else { word.append(letter) }
    }
    if !writing { put() }
    return words
  }

  /// More than this and it’s drawn a paragraph at a time once it’s finished, as nothing’s left to come that could move it.
  static let many = 300
  /// A stretch with no new line in it.
  struct Stretch: Equatable, Identifiable {
    let nth: Int
    let text: String
    let breaks: Int
    var id: Int { nth }
  }
  static func stretches(_ text: String) -> [Stretch] {
    var all: [Stretch] = [], breaks = 0
    for (n, line) in text.split(separator: "\n", omittingEmptySubsequences: false).enumerated() {
      if n > 0 { breaks += 1 }
      let its = line.trimmingCharacters(in: .whitespaces)
      guard !its.isEmpty else { continue }
      all.append(Stretch(nth: all.count, text: its, breaks: all.isEmpty ? 0 : breaks))
      breaks = 0
    }
    return all
  }
}

/// Where words go, one after another and down a line where there’s no more room. More words never move the ones before them.
struct MindFlow: Equatable {
  struct Size: Equatable {
    var wide: Double
    var high: Double
    var breaks = 0
  }
  let spots: [(x: Double, y: Double)]
  let wide: Double
  let high: Double

  init(_ words: [Size], room: Double, space: Double, line: Double, paragraph: Double) {
    var spots: [(x: Double, y: Double)] = [], x = 0.0, y = 0.0, tall = 0.0, most = 0.0
    for word in words {
      let isNew = !spots.isEmpty && (word.breaks > 0 || x + space + word.wide > room + 0.5)
      if isNew {
        y += tall + (word.breaks > 1 ? paragraph : line)
        x = 0
        tall = 0
      } else if !spots.isEmpty { x += space }
      spots.append((x, y))
      x += word.wide
      tall = max(tall, word.high)
      most = max(most, x)
    }
    self.spots = spots
    wide = most
    high = y + tall
  }
  static func == (a: MindFlow, b: MindFlow) -> Bool { a.wide == b.wide && a.high == b.high && a.spots.count == b.spots.count && zip(a.spots, b.spots).allSatisfy { $0.x == $1.x && $0.y == $1.y } }
}

/// When each word comes: one after another, at once for the first, and never waiting long for a lot of them.
struct MindTurns {
  private var times: [Double] = []
  /// How long before this one, from now.
  mutating func wait(_ nth: Int, of count: Int, now: Double, apart: Double = 0.045) -> Double {
    let step = min(apart, 1.6 / Double(max(1, count)))
    while times.count <= nth { times.append(max(now, (times.last ?? now - step) + step)) }
    return min(1.8, max(0, times[nth] - now))
  }
}

/// What a finger on the orb means, and when listening ends by itself.
enum MindHold {
  /// How long it’s held before it listens.
  static let after = 0.28
  /// How far it’s slid away to think better of it.
  static let far = 96.0

  static func isAway(_ x: Double, _ y: Double) -> Bool { (x * x + y * y).squareRoot() > far }
  static func said(_ text: String) -> Bool { text.contains { $0.isLetter || $0.isNumber } }

  enum Left: Equatable { case waits, stops, asks }
  /// The finger’s gone. Only sliding away, or the phone taking the finger, forgets it. Whether any words have come yet has nothing to do with it: they can be seconds behind, and
  /// are asked or missed out loud, never thrown away quietly. (The first time, iOS’s own question takes the finger, before it’s listening: it says when it’s ready.)
  static func left(isAway: Bool, isCancelled: Bool, isStarting: Bool) -> Left { isAway ? .stops : isStarting ? .waits : isCancelled ? .stops : .asks }

  enum Next: Equatable { case goesOn, asks }
  /// For somebody who pressed once to talk and has nothing to let go of: it’s asked once they’ve been quiet for a while. Where nothing’s come at all it’s longer, and what was said may still be being worked out.
  static func next(said: Bool, quiet: Double) -> Next { quiet >= (said ? 2.5 : 8) ? .asks : .goesOn }

  /// What’s heard in two: what won’t change, and what may yet. `settled` is how many letters won’t, and only whole words are said to be.
  static func parts(_ text: String, settled: Int) -> (settled: String, rest: String) {
    let at = text.index(text.startIndex, offsetBy: min(text.count, max(0, settled)))
    return (String(text[..<at]), String(text[at...]))
  }

  /// How high each bar of the voice is, 0 to 1, for so many bars: the newest are at the end, and it’s lower towards both ends.
  static func bars(_ level: [Float], count: Int) -> [Double] {
    guard count > 0 else { return [] }
    let had = Array(level.suffix(count)).map { MindSums.within(Double($0)) }, all = Array(repeating: 0, count: count - had.count) + had
    return all.enumerated().map { i, one in
      let from = Double(i) / Double(max(1, count - 1)), ends = min(1, min(from, 1 - from) * 5 + 0.35)
      return max(0.09, one.squareRoot() * ends)
    }
  }
}
