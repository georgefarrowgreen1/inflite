// A ride while it’s on: what comes in is kept first and counted after, and this says what there is to show and to say aloud.
// It knows no phone, and is told the time, so a ride can be tried from beginning to end, and cut off anywhere. The phone’s
// half is RideRecorder.
import Foundation

/// What there is to say of one indoors, and only of one.
struct InsideNow: Codable, Equatable {
  /// of what the session asks
  var percent: Double
  /// `TrainerSums.Stands`: none, on, away, taken or cannot
  var trainer = "none"
  /// the watts it’s being held to. Nil while it’s held to nothing
  var aim: Double?
  /// it’s paused because they stopped pedalling, and carries on when they do
  var waits: Bool?

  var words: [String: Any] {
    var out: [String: Any] = ["percent": percent, "trainer": trainer]
    out["aim"] = aim
    out["waits"] = waits
    return out
  }
}

/// How the ride is now, for the page.
struct RideNow: Codable, Equatable {
  let id, account, sport: String
  /// on, paused or finished
  let state: String
  /// milliseconds of it, less pauses, and how many of those they were moving for
  let ms, moving: Double
  let metres, climb: Double
  let spd, acc: Double?
  let hr, pwr, cad: Double?
  /// 0 to 1
  let battery: Double?
  /// which of the workout’s parts is on
  let step: Int?
  /// how many readings it has
  let rows: Int
  /// when the phone stopped the app in the middle of it, which is why it’s paused
  let cut: Double?
  /// readings that couldn’t be written to the phone. They’re held, and tried again
  let unkept: Int?
  /// it’s paused, and nothing’s being listened for: it has been so long, or the app has been closed since
  var rests: Bool?
  /// milliseconds that were missed when the phone stopped the app, and it carried on by itself
  var missed: Double?
  /// it’s indoors
  var inside: InsideNow?

  /// As the page gets it: what isn’t known of these three is said, and of the rest left out.
  var words: [String: Any] {
    var out: [String: Any] = [
      "id": id, "account": account, "sport": sport, "state": state, "ms": ms, "moving": moving, "metres": metres, "climb": climb, "rows": rows,
      "spd": spd ?? NSNull(), "acc": acc ?? NSNull(), "battery": battery ?? NSNull(),
    ]
    out["hr"] = hr
    out["pwr"] = pwr
    out["cad"] = cad
    out["step"] = step
    out["cut"] = cut
    out["unkept"] = unkept
    out["rests"] = rests
    out["missed"] = missed
    out["inside"] = inside?.words
    return out
  }
}

final class RideGoing {
  let book: RideBook
  private(set) var sums: RideSums
  let figures: RideFigures
  let signs: RideSigns
  private var follow: RideFollow?
  /// the time of the last reading or mark. Nothing’s ever earlier than it
  private var last: Double
  /// when a place last came at all, good or bad. They come late, by a second or more on some phones
  private var came: Double
  /// when a place last came that could be believed, or it began or carried on
  private var heard: Double
  private(set) var quiet = false
  private var units: Int
  private var step: Int?
  private var saidLow = false
  /// milliseconds that were missed when it carried on by itself after the phone stopped the app, which they may not know of. Only that time: what was
  /// missed before they carried on themselves, they’ve been asked about
  private var missed: Double?
  /// the last while of it, for a speed that doesn’t jump about
  private var lately: [(ms: Double, metres: Double)] = []

  var ride: RideStart { book.record.ride }
  var state: RideRecord.State { book.record.state }
  /// There’s no place in it: none’s waited for, none’s lost, and time and sensors are all there is.
  var isInside: Bool { ride.inside != nil }

  /// Milliseconds: longer than this with no place and there’s no signal; and how long the last speed’s taken over.
  private static let silent = 12_000.0, over = 15_000.0
  private static let day = 86_400_000.0
  /// Milliseconds: paused for so long, and it’s more likely to have been forgotten than to be carried on with from the lock screen.
  static let waited = 10_800_000.0
  /// Milliseconds since the phone stopped the app, in which it carries on by itself: where iOS has started the app again, so the phone’s still in a
  /// pocket, and where they’ve opened it, as closing it may have been how they stopped. The second is the page’s own (`BACK`, app/src/parts/ride/runner.ts).
  static let woken = 600_000.0, opened = 60_000.0
  /// Milliseconds: once no place has come for the first, a sensor’s kept by itself each second, and with none only the time,
  /// so that a phone that stops never loses more than the last.
  private static let waits = 3_000.0, alone = 900.0, bare = 5_000.0

  /// A new one, on the disk before this returns.
  init(new ride: RideStart, at: Double, shelf: RideShelf) throws {
    book = try RideBook(new: ride, at: at, shelf: shelf)
    sums = .of(book.record, [])
    figures = RideFigures(ride.words, sport: ride.sport)
    signs = RideSigns(ride.words, shows: figures.shows, sport: ride.sport, isInside: ride.inside != nil)
    follow = ride.line.flatMap { RideFollow($0) }
    last = at
    came = at
    heard = at
    units = 0
  }

  /// One that’s on the disk. If it was still going, the phone stopped the app in the middle of it: it’s paused where its
  /// readings end, so that the time since isn’t counted, until they say whether to carry on.
  init(_ record: RideRecord, shelf: RideShelf) {
    book = RideBook(record, shelf: shelf)
    let readings = book.readings(), end = max(readings.last?.ms ?? 0, record.marks.last?.at ?? 0)
    if record.state == .on {
      book.mark(.gap, at: end)
      book.mark(.pause, at: end)
    }
    sums = .of(book.record, readings)
    figures = RideFigures(record.ride.words, sport: record.ride.sport)
    signs = RideSigns(record.ride.words, shows: figures.shows, sport: record.ride.sport, isInside: record.ride.inside != nil)
    follow = record.state == .finished ? nil : record.ride.line.flatMap { RideFollow($0) }
    last = end
    came = end
    heard = end
    units = Int(sums.metres / figures.unit)
    step = stepNow(at: end)?.index
    saidLow = record.marks.contains { $0.what == .low }
  }

  // MARK: What comes in. Each gives what there is to say aloud.

  /// A place, with whatever the sensors say at the time. `at`: now, which is a little after it was there.
  func take(_ reading: RideReading, at: Double? = nil, battery: Double? = nil) -> [String] {
    guard state == .on else { return [] }
    came = max(at ?? reading.ms, last)
    guard reading.ms > last else { return [] }
    write(reading, battery)
    guard sums.found == reading.ms else { return [] }
    heard = reading.ms
    quiet = false
    lately.append((reading.ms, sums.metres))
    lately.removeAll { $0.ms < reading.ms - Self.over }
    var say: [String] = []
    if let lap = ride.lap, sums.metres - sums.lapped >= lap { book.mark(.lap, at: reading.ms); sums.mark(.lap, at: reading.ms) }
    let whole = Int(sums.metres / figures.unit)
    if whole > units {
      units = whole
      let far = told("far", ["n": String(whole)])
      // (the page’s words are for many of them)
      say += whole == 1 ? far.map { $0.replacingOccurrences(of: "1 miles", with: "1 mile") } : far
    }
    if follow != nil, let lat = reading.lat, let lon = reading.lon, let acc = reading.acc {
      let was = follow!.on
      follow!.step(.init(at: reading.ms, lat: lat, lon: lon, near: acc))
      if was == .on, follow!.on == .off { say += told("off", ["far": figures.away(follow!.away ?? 0)]) }
      if was == .off, follow!.on == .on { say += told("on") }
    }
    return say
  }

  /// Once a second, whether or not a place has come: time goes on without one, and so do sensors.
  func tick(at: Double, _ sensors: RideReading, battery: Double? = nil) -> [String] {
    guard state == .on, at > last else { return [] }
    var say: [String] = []
    if isInside || at - came >= Self.waits, at - last >= (sensors.isEmpty ? Self.bare : Self.alone) {
      var alone = sensors
      alone.ms = at
      write(alone, battery)
    }
    if !isInside, !quiet, at - heard > Self.silent {
      quiet = true
      lately = []
      // (only where there was one to lose)
      if sums.found != nil {
        mark(.gap, at: at)
        say += told("lost")
      }
    }
    let now = stepNow(at: at)
    if now?.index != step {
      step = now?.index
      if let now { say += told("step", ["name": now.step.name, "target": Self.target(now.step, percent: book.record.percent ?? 100)]) }
    }
    if let battery, battery <= 0.2, !saidLow {
      saidLow = true
      mark(.low, at: at)
      say += told("low")
    }
    return say
  }

  private func write(_ reading: RideReading, _ battery: Double?) {
    // (a phone that’s nearly flat may stop at any moment)
    book.add(reading, sure: (battery ?? 1) <= 0.1)
    sums.take(reading)
    last = reading.ms
  }

  /// Something they pressed. What can’t follow from how it is now is let go by: it was pressed twice, or in two places.
  @discardableResult func press(_ what: RideMark.What, at: Double) -> Bool {
    switch (what, state) {
    // (after a day it’s another ride: the page counts nothing that comes so long after the rest, so it can only be finished)
    case (.resume, .paused) where at - last > Self.day: return false
    // (never at the very moment of another mark: a gap and a pause together say that the phone stopped the app)
    case (.pause, .on): mark(what, at: max(at, last + 1))
    case (.lap, .on), (.resume, .paused), (.end, .on): mark(what, at: at)
    // (one that was cut off ended then, and not when somebody found it)
    case (.end, .paused): mark(what, at: book.record.cut ?? at)
    default: return false
    }
    if what == .resume {
      came = last
      heard = last
      quiet = false
    }
    if what != .lap { lately = [] }
    return true
  }

  private func mark(_ what: RideMark.What, at: Double) {
    last = max(last, at)
    book.mark(what, at: last)
    sums.mark(what, at: last)
  }

  /// It’s been paused for so long that nothing need be listened for any more. It’s still theirs to carry on or finish, just as it is.
  func isLeft(at: Double) -> Bool { state == .paused && at - last >= Self.waited }

  /// Whether it’s to carry on with nobody asking. Only one the phone cut off, never one they paused. `opened`: by them, and not by iOS.
  func carriesOn(at: Double, opened: Bool) -> Bool {
    guard let cut = book.record.cut else { return false }
    return at - cut <= (opened ? Self.opened : Self.woken)
  }
  /// What was missed stays a gap: nothing’s joined over it, and its time isn’t counted.
  @discardableResult func carryOn(at: Double) -> Bool {
    guard let cut = book.record.cut, press(.resume, at: at) else { return false }
    missed = last - cut
    return true
  }

  /// Nothing’s left on its way to the disk.
  func settle() { book.flush(sure: true) }

  // MARK: What it says

  /// `heard`: the phone’s listening for it.
  func now(at: Double, _ sensors: RideReading?, battery: Double?, heard: Bool = true) -> RideNow {
    let time = sums.now(at: max(at, last)), going = state == .on, near = { (x: Double) in (x * 10).rounded() / 10 }
    var now = RideNow(
      id: ride.id, account: ride.account, sport: ride.sport, state: state.rawValue, ms: time.ms.rounded(), moving: time.moving.rounded(), metres: near(sums.metres),
      climb: near(sums.climb), spd: going && !quiet ? sums.spd : nil, acc: going && !quiet ? sums.acc : nil, hr: sensors?.hr, pwr: sensors?.pwr, cad: sensors?.cad,
      battery: battery, step: stepNow(at: max(at, last))?.index, rows: book.count, cut: book.record.cut, unkept: book.held.isEmpty ? nil : book.held.count,
      rests: state == .paused && !heard && book.record.cut == nil ? true : nil, missed: state == .finished ? nil : missed)
    if isInside { now.inside = InsideNow(percent: book.record.percent ?? 100) }
    return now
  }

  /// `clock`: what the ride’s own time is as a date. `reachable`: the app can start it again from here. `sensors`: what they say now, for one indoors.
  /// `waits`: for their legs. `isBare`: nothing’s joined, so nobody will be awake to change what it says.
  func shown(at: Double, clock: (Double) -> Date = { Date(timeIntervalSince1970: $0 / 1000) }, reachable: Bool = true, sensors: RideReading? = nil, waits: Bool = false, isBare: Bool = false) -> RideShown {
    let at = max(at, last), time = sums.now(at: at).ms, step = stepNow(at: at)
    var steady: Double? = quiet ? nil : sums.spd
    if let first = lately.first, let end = lately.last, end.ms - first.ms > 3000 { steady = (end.metres - first.metres) / (end.ms - first.ms) * 1000 }
    let shown: RideShown.State = state == .finished ? .finished : state == .on ? .on : book.record.cut != nil || !reachable ? .cut : .paused
    var all = RideShown(
      state: shown, since: clock(at - time), time: RideFigures.clock(time), distance: figures.distance(sums.metres),
      third: quiet && figures.shows != .climb ? nil : figures.third(spd: steady ?? 0, climb: sums.climb),
      step: step.map { [$0.step.name, Self.target($0.step)].filter { !$0.isEmpty }.joined(separator: ", ") }, stepEnds: step.flatMap { shown == .on ? clock(at + $0.left) : nil })
    guard isInside else { return all }
    // (the name alone: there’s no room there for what it asks, and the two kinds of data together may only be so much)
    all.step = nil
    all.part = step.map { String($0.step.name.prefix(RideSigns.short)) }
    all.tone = step?.step.tone
    all.watts = sensors?.pwr.map { Int($0.rounded()) }
    all.hr = sensors?.hr.map { Int($0.rounded()) }
    let whole = ride.steps.reduce(0) { $0 + $1.seconds } * 1000
    all.at = whole > 0 ? (min(1, time / whole) * 1000).rounded() / 1000 : nil
    all.waits = waits && shown == .paused ? true : nil
    guard isBare else { return all }
    // (only the time goes on by itself: a part would stay the same long after it was over)
    all.isBare = true
    (all.part, all.tone, all.at, all.stepEnds) = (nil, nil, nil, nil)
    return all
  }

  /// The part that’s on, and how much of it’s behind them, 0 to 1: what the trainer’s told is worked out from it.
  func part(at: Double) -> (step: RideStep, done: Double)? {
    stepNow(at: max(at, last)).map { ($0.step, 1 - $0.left / ($0.step.seconds * 1000)) }
  }

  /// Which part of the workout it is by now, and how long that has left. It goes by the time that counts, so a pause holds it.
  private func stepNow(at: Double) -> (index: Int, step: RideStep, left: Double)? {
    var left = sums.now(at: at).ms
    for (i, step) in ride.steps.enumerated() {
      if left < step.seconds * 1000 { return (i, step, step.seconds * 1000 - left) }
      left -= step.seconds * 1000
    }
    return nil
  }

  /// "180 to 200 watts", or what the workout says of it.
  static func target(_ step: RideStep, percent: Double = 100) -> String {
    guard let watts = step.watts, watts.count == 2 else { return step.cue ?? "" }
    let a = Int((watts[0] * percent / 100).rounded()), b = Int((watts[1] * percent / 100).rounded())
    return a == b ? "\(a) watts" : "\(a) to \(b) watts"
  }

  /// The page’s own words for it, if it wants it said. One with nothing to put in a place loses the comma before it too.
  private func told(_ key: String, _ parts: [String: String] = [:]) -> [String] {
    guard var words = ride.words[key], !words.isEmpty else { return [] }
    for (name, value) in parts {
      if value.isEmpty { words = words.replacingOccurrences(of: ", {\(name)}", with: "") }
      words = words.replacingOccurrences(of: "{\(name)}", with: value)
    }
    return [words]
  }
}

extension InsideBit {
  /// Forty at the most, as what a Live Activity’s made with and what it’s told may only be 4 KB between them. Neighbours that are as hard as each other
  /// are joined first, and then the shortest into the shorter of those beside it. To three places, and they always come to one.
  static let most = 40
  static func few(_ steps: [RideStep]) -> [InsideBit] {
    let whole = steps.reduce(0) { $0 + $1.seconds }
    guard whole > 0 else { return [] }
    var all = steps.map { InsideBit(wide: $0.seconds / whole, high: min(1, max(0, $0.high ?? 0.5)), tone: $0.tone ?? "mid") }
    if all.count > most {
      all = all.reduce(into: []) { out, bit in
        if let was = out.last, was.tone == bit.tone { out[out.count - 1] = was.joined(bit) } else { out.append(bit) }
      }
    }
    while all.count > most, let i = all.indices.min(by: { all[$0].wide < all[$1].wide }) {
      let to = i == 0 ? 1 : i == all.count - 1 || all[i - 1].wide <= all[i + 1].wide ? i - 1 : i + 1
      all[to] = all[to].joined(all[i])
      all.remove(at: i)
    }
    var edge = 0.0, was = 0.0
    return all.map { bit in
      edge += bit.wide
      let now = (edge * 1000).rounded(), wide = (now - was) / 1000
      was = now
      return InsideBit(wide: wide, high: (bit.high * 1000).rounded() / 1000, tone: bit.tone)
    }
  }
  /// As wide as both, as high as the two come to, and still what this one was.
  private func joined(_ other: InsideBit) -> InsideBit {
    let both = wide + other.wide
    return InsideBit(wide: both, high: both > 0 ? (high * wide + other.high * other.wide) / both : high, tone: tone)
  }
}

/// What’s to be said aloud, kept while they’re talking to Ask and said in its order once they’ve finished: “Your battery’s low” is only ever said once.
struct RideHeld {
  private var kept: [String] = []
  var any: Bool { !kept.isEmpty }
  /// What’s to be said now, of this and all that’s been kept.
  mutating func now(_ new: [String], isTalking: Bool) -> [String] {
    kept += new
    guard !isTalking else { return [] }
    defer { kept = [] }
    return kept
  }
}
