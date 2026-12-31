import CryptoKit
import Foundation

/// One of the next week’s sessions, as the page gives it for Apple’s Workout app on their Watch. Everything in it’s ready to use: the page has turned what
/// each part asks into watts, or metres a second. It says nothing of how they are.
///
/// `WatchMade` is how the Watch has one, with nothing of Apple’s in it so that it’s tested without a phone, and `WatchPlans` makes Apple’s own of that.
struct WatchGiven: Codable, Equatable {
  /// Rides by power, and runs by pace. Nothing else goes to the Watch.
  enum Sport: String, Codable { case ride, run }

  /// One part of it, or some that are gone through `repeat` times. One with neither `secs` nor `metres` goes on until they say.
  struct Step: Codable, Equatable {
    enum Kind: String, Codable { case warmup, work, steady, rest, cooldown, free }
    var kind: Kind?
    /// “4 min, 250 W”: what it asks is in its name too, as not every Watch shows it
    var name: String?
    var secs: Double?
    var metres: Double?
    /// lowest and highest: watts, and metres a second
    var watts: [Double]?
    var speed: [Double]?
    var `repeat`: Int?
    var steps: [Step]?
  }

  let id: String
  /// When it starts, or only which day, “2026-12-22”, if they haven’t said when: one of the two
  var starts: Date?
  var day: String?
  let title: String
  let sport: Sport
  let steps: [Step]

  /// As many as Apple keeps for an app at once
  static let most = 15

  /// Nil for anything that isn’t all right.
  static func read(_ given: Any) -> [WatchGiven]? {
    guard given is [Any], JSONSerialization.isValidJSONObject(given), let data = try? JSONSerialization.data(withJSONObject: given),
      let all = try? JSONDecoder.inflite.decode([WatchGiven].self, from: data), all.count <= most, all.allSatisfy(\.isGood)
    else { return nil }
    return all
  }

  private var isGood: Bool {
    guard Self.fits(id, "[A-Za-z0-9_.:-]{1,100}"), (1...200).contains(title.utf16.count), (starts == nil) != (day == nil) else { return false }
    if let day, !Self.fits(day, "[0-9]{4}-[0-9]{2}-[0-9]{2}") { return false }
    return (1...300).contains(steps.count) && steps.allSatisfy { $0.steps == nil && $0.repeat == nil ? $0.isPart : $0.isRepeat }
  }
  private static func fits(_ s: String, _ shape: String) -> Bool { s.range(of: "\\A\(shape)\\z", options: .regularExpression) != nil }
}

extension WatchGiven.Step {
  /// Some of them gone through again and again, and never one of those in another.
  fileprivate var isRepeat: Bool {
    guard let again = self.repeat, let steps, kind == nil, name == nil, secs == nil, metres == nil, watts == nil, speed == nil else { return false }
    return (1...100).contains(again) && (1...300).contains(steps.count) && steps.allSatisfy(\.isPart)
  }
  fileprivate var isPart: Bool {
    guard kind != nil, let name, (1...100).contains(name.utf16.count), self.repeat == nil, steps == nil, secs == nil || metres == nil, watts == nil || speed == nil else { return false }
    if let secs, !(1...86_400).contains(secs) { return false }
    if let metres, !(1...1_000_000).contains(metres) { return false }
    return Self.isRange(watts, most: 3000) && Self.isRange(speed, most: 15)
  }
  private static func isRange(_ its: [Double]?, most: Double) -> Bool {
    guard let its else { return true }
    return its.count == 2 && its[0] > 0 && its[0] <= its[1] && its[1] <= most
  }
}

extension WatchGiven {
  /// What it’s known by there. It’s made of the session and what’s in it, so one that’s changed is another and one that hasn’t is left alone. Not of when it is.
  var mark: UUID {
    let coder = JSONEncoder()
    coder.outputFormatting = .sortedKeys
    let what = (try? coder.encode(WatchGiven(id: id, starts: nil, day: nil, title: title, sport: sport, steps: steps))) ?? Data(id.utf8)
    let b = Array(SHA256.hash(data: what))
    // (marked as made from something, and not by chance)
    return UUID(uuid: (b[0], b[1], b[2], b[3], b[4], b[5], b[6] & 0x0f | 0x80, b[7], b[8] & 0x3f | 0x80, b[9], b[10], b[11], b[12], b[13], b[14], b[15]))
  }

  /// When to put it there. Apple wants a time, so with only a day it’s the middle of it.
  func at(in calendar: Calendar) -> WatchTime? {
    if let starts {
      let its = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: starts)
      return WatchTime(its)
    }
    guard let its = day?.split(separator: "-").compactMap({ Int($0) }), its.count == 3 else { return nil }
    return WatchTime(year: its[0], month: its[1], day: its[2], hour: 12, minute: 0)
  }
}

/// A time as the clock on the wall has it.
struct WatchTime: Hashable {
  let year, month, day, hour, minute: Int
  var parts: DateComponents { DateComponents(year: year, month: month, day: day, hour: hour, minute: minute) }
}
extension WatchTime {
  /// Nil without a day. Whatever else is in it’s let be.
  init?(_ its: DateComponents) {
    guard let year = its.year, let month = its.month, let day = its.day else { return nil }
    self.init(year: year, month: month, day: day, hour: its.hour ?? 0, minute: its.minute ?? 0)
  }
}

/// A session, taken apart as the Watch has them: one warm-up, what’s gone through once or again and again, and one cool-down.
struct WatchMade: Equatable {
  enum Goal: Equatable { case secs(Double), metres(Double), open }
  enum Target: Equatable { case watts(ClosedRange<Double>), speed(ClosedRange<Double>) }
  struct Part: Equatable {
    /// or it’s to get their breath back
    let isWork: Bool
    let goal: Goal
    let target: Target?
    let name: String
  }
  struct Block: Equatable {
    var times: Int
    var parts: [Part]
  }
  private(set) var warmup: Part?
  private(set) var blocks: [Block] = []
  private(set) var cooldown: Part?

  init(_ given: WatchGiven) {
    var steps = given.steps
    // (there has to be something besides the two)
    if steps.contains(where: { $0.kind != .warmup && $0.kind != .cooldown }) {
      if let first = steps.first, first.kind == .warmup {
        warmup = Part(first)
        steps.removeFirst()
      }
      if let last = steps.last, last.kind == .cooldown {
        cooldown = Part(last)
        steps.removeLast()
      }
    }
    var isOpen = false
    for step in steps {
      if let times = step.repeat, let its = step.steps {
        blocks.append(Block(times: times, parts: its.map(Part.init)))
        isOpen = false
      } else if isOpen {
        blocks[blocks.count - 1].parts.append(Part(step))
      } else {
        blocks.append(Block(times: 1, parts: [Part(step)]))
        isOpen = true
      }
    }
  }
}

extension WatchMade.Part {
  fileprivate init(_ step: WatchGiven.Step) {
    isWork = step.kind != .rest && step.kind != .cooldown
    name = step.name ?? ""
    if let secs = step.secs { goal = .secs(secs) } else if let metres = step.metres { goal = .metres(metres) } else { goal = .open }
    if let w = step.watts, w.count == 2, w[0] <= w[1] { target = .watts(w[0]...w[1]) } else if let s = step.speed, s.count == 2, s[0] <= s[1] { target = .speed(s[0]...s[1]) } else { target = nil }
  }
}

/// One of InFlite’s on the Watch, and when it is.
struct WatchSpot: Hashable {
  let id: UUID
  let at: WatchTime?
}
/// What there is to do for the Watch to have what’s wanted: which go, of what it had, and which come. What’s the same isn’t touched, so one they’ve done there stays done.
struct WatchChange {
  let goes, comes: [Int]
  init(had: [WatchSpot], wants: [WatchSpot]) {
    let old = Set(had), new = Set(wants)
    goes = had.indices.filter { !new.contains(had[$0]) }
    comes = wants.indices.filter { !old.contains(wants[$0]) }
  }
}
