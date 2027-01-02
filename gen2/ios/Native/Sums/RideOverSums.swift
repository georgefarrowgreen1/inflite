import Foundation

/// What’s over the engine’s picture during a ride in Astra, along a road before it, or in a ride seen again. app/src/native/parts-astra.ts says each of these (`Glass`).
struct RideOver: Decodable, Equatable {
  enum Kind: String, Decodable { case ride, look, watch }
  struct Figure: Decodable, Equatable, Identifiable {
    var id: String
    var value: String
    var unit: String
    var said: String
    var zone: Int?
    var heart: Bool?
  }
  struct Ahead: Decodable, Equatable {
    var points: [Double]
    var value: String
    var detail: String
    var said: String
  }
  struct Step: Decodable, Equatable {
    var title: String
    var left: String
    var next: String?
  }
  struct Ways: Decodable, Equatable {
    struct Way: Decodable, Equatable, Identifiable {
      var id: String
      var label: String
      var says: String
      var turn: String
      var on: Bool?
    }
    var title: String
    var items: [Way]
  }
  struct Dial: Decodable, Equatable {
    var label: String
    var value: String
    var less: Act
    var more: Act
  }
  struct Slide: Decodable, Equatable {
    var id: String
    var label: String
    var value: Double
    var to: Double
    var said: String
  }
  struct Choose: Decodable, Equatable, Identifiable {
    struct Item: Decodable, Equatable, Identifiable {
      var id: String
      var label: String
    }
    var id: String
    var label: String
    var on: String
    var items: [Item]
  }
  /// Who’s near on the road, as a page of its own in the sheet: only while that’s open.
  struct Who: Decodable, Equatable {
    struct Rider: Decodable, Equatable, Identifiable {
      var id: String
      var label: String
      var says: String
      var end: String
      var you: Bool?
      var ink: String?
    }
    var title: String
    var lines: [String]
    var riders: [Rider]
    var choose: [Choose]?
    var acts: [Act]
  }

  var kind: Kind
  var place: String
  var says: String?
  var main: Figure?
  var figs: [Figure]
  var ahead: Ahead?
  var step: Step?
  var ways: Ways?
  var told: String?
  var dial: Dial?
  var slide: Slide?
  var acts: [Act]
  var more: [Act]
  var choose: [Choose]?
  var who: Who?

  private enum CodingKeys: String, CodingKey { case kind = "is", place, says, main, figs, ahead, step, ways, told, dial, slide, acts, more, choose, who }
}

enum RideOverSums {
  /// Where what’s pressed on it is said to be.
  static let at = "/~glass"
  /// What opens who’s on the road, and is told as that’s shut.
  static let who = "who"
  /// How long that page waits for the first word of them before it says it can’t see who’s near.
  static let waits: TimeInterval = 3
  /// How long what’s over a ride stays with nothing more said of it. Then it goes, and the engine’s own is what’s there: it’s back by then, as the page trusts the app’s word for less.
  static let good: TimeInterval = 4

  /// Given by the page, and read whole or not at all. With nothing to stop it by, it isn’t one.
  static func read(_ given: Any) -> RideOver? {
    guard JSONSerialization.isValidJSONObject(given), let data = try? JSONSerialization.data(withJSONObject: given), data.count < 40_000, let over = try? JSONDecoder().decode(RideOver.self, from: data) else { return nil }
    let stops = over.kind == .ride ? "pause" : "done"
    return over.acts.contains { $0.id == stops && $0.off != true } ? over : nil
  }
  static func isGood(since: Date?, now: Date) -> Bool { since.map { now.timeIntervalSince($0) < good && now.timeIntervalSince($0) > -1 } ?? false }
  /// Only over the engine’s own picture, with nothing else in front.
  static func shows(_ over: RideOver?, isWeb: Bool, path: String, world: String, isCovered: Bool) -> Bool { over != nil && isWeb && path == world && !isCovered }
  /// Whether what’s open over it, from More, can stay: who’s on the road was shut from there, as one of them’s shown on the map.
  static func keeps(_ over: RideOver?, hadWho: Bool) -> Bool { !(hadWho && over?.who == nil) }
  /// The next kilometre of a road, for the edge that’s drawn of it: a height every 25 metres from where they are.
  static func hills(_ points: [Double]) -> OutPart.Hills {
    let far = Double(max(1, points.count - 1)) * 25
    return OutPart.Hills(heights: points, far: far, along: 0, shows: far, top: nil)
  }

  /// What’s behind the words over the world, and how much of it there is over glass that may be as pale as snow: enough for the softer words too.
  static let night: UInt32 = 0x090c14
  static let plate = 0.74
}

/// What’s pressed at the foot, each always in the same place: lap, pause and the map. What has to say what it is in words has one or two wide ones instead.
struct RideFoot: Equatable {
  var left: Act?
  var middle: Act?
  var right: Act?
  var wides: [Act] = []
  /// Everything else, for the corner.
  var more: [Act]

  init(_ over: RideOver) {
    more = over.more
    guard over.kind == .ride, let pause = over.acts.first(where: { $0.id == "pause" }), over.acts.allSatisfy({ ["lap", "pause", "map"].contains($0.id) }) else {
      wides = over.acts
      return
    }
    middle = pause
    left = over.acts.first { $0.id == "lap" }
    right = over.acts.first { $0.id == "map" } ?? over.more.first { $0.id == "map" }
    more.removeAll { $0.id == "map" }
  }
}

/// Where each figure goes: how long and how far beside the large one, the three that change with every turn of the pedals under it, and how steep it is with the road ahead where there’s no room there.
struct RideOverFigures: Equatable {
  var side: [RideOver.Figure]
  var cells: [RideOver.Figure]
  var slope: RideOver.Figure?
  /// There’s no power to be read: the trainer’s gone, or hasn’t come.
  var isLost: Bool

  init(_ over: RideOver) {
    let beside = ["time", "far"]
    side = over.figs.filter { beside.contains($0.id) }
    cells = over.figs.filter { !beside.contains($0.id) }
    isLost = over.main?.value == "–"
    if cells.count > 3, let at = cells.firstIndex(where: { $0.id == "slope" }) { slope = cells.remove(at: at) }
    cells = Array(cells.prefix(3))
  }
}
