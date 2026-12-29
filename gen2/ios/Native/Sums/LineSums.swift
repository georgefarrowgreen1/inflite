import Foundation

/// A route as it’s drawn and flown: where its line goes, how far along each point is, and where whoever’s flying it is looking.
/// Read as a ride reads it (App/RideFollow.swift), so that one line is never two. Pure, and tested.
struct LineSums: Equatable {
  struct Point: Equatable { let lat, lon: Double }

  let points: [Point]
  /// Metres along it, a point at a time.
  let marks: [Double]
  var length: Double { marks.last ?? 0 }

  /// Nil for a line that can’t be read, or goes nowhere.
  init?(_ encoded: String) {
    let read = RideFollow.decode(encoded)
    var points: [Point] = [], marks: [Double] = []
    for (i, p) in read.enumerated() {
      let more = i == 0 ? 0 : RideFollow.apart(read[i - 1], p)
      // (the same place twice has no way it’s facing)
      if i > 0, more == 0 { continue }
      points.append(Point(lat: p.lat, lon: p.lon))
      marks.append((marks.last ?? 0) + more)
    }
    guard points.count > 1 else { return nil }
    self.points = points
    self.marks = marks
  }

  /// Where it is after so many metres. Before the start is the start, and past the end is the end.
  func at(_ metres: Double) -> Point {
    if metres <= 0 { return points[0] }
    if metres >= length { return points[points.count - 1] }
    var low = 0, high = marks.count - 1
    while low < high {
      let middle = (low + high + 1) / 2
      if marks[middle] <= metres { low = middle } else { high = middle - 1 }
    }
    let a = points[low], b = points[low + 1], k = (metres - marks[low]) / (marks[low + 1] - marks[low])
    return Point(lat: a.lat + (b.lat - a.lat) * k, lon: Self.wrap(a.lon + Self.wrap(b.lon - a.lon) * k))
  }

  /// Which way `b` is from `a`: degrees from north, 0 to 360.
  static func bearing(_ a: Point, _ b: Point) -> Double {
    let rad = Double.pi / 180, east = wrap(b.lon - a.lon) * cos((a.lat + b.lat) / 2 * rad), north = b.lat - a.lat
    return (atan2(east, north) / rad + 360).truncatingRemainder(dividingBy: 360)
  }
  /// Degrees, brought round to -180 to 180: the short way from one heading, or one side of the date line, to the other.
  static func wrap(_ degrees: Double) -> Double {
    (-180...180).contains(degrees) ? degrees : ((degrees + 180).truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360) - 180
  }

  /// Heights as a shape, 0 to 1, for as many places as there’s room for. A flat ride looks flat: less than 60 metres between
  /// the lowest and the highest doesn’t fill it.
  static func shape(_ heights: [Double], most: Int = 120) -> [Double] {
    let real = heights.filter(\.isFinite)
    guard real.count > 1, most > 1, let low = real.min(), let high = real.max() else { return [] }
    let many = min(most, real.count), span = max(60, high - low)
    return (0..<many).map { i in
      let x = Double(i) * Double(real.count - 1) / Double(many - 1), a = Int(x), b = min(a + 1, real.count - 1)
      return (real[a] + (real[b] - real[a]) * (x - Double(a)) - low) / span
    }
  }
}

/// Flying along a route: a step at a time, whatever the screen’s doing. It looks a little way ahead, turns gently, and goes higher the
/// faster it has to go, so that a long ride isn’t a blur and a short one isn’t a crawl.
struct FlightSums: Equatable {
  let line: LineSums
  /// How long all of it takes, in seconds.
  let lasts: Double
  /// How far off the camera is, in metres.
  let far: Double
  /// How far it looks ahead for the way it’s facing.
  let ahead: Double
  private(set) var metres = 0.0
  private(set) var heading: Double
  /// 0 to 1. It sets off gently and comes to rest gently.
  private var pace = 0.0

  var speed: Double { line.length / lasts }
  var part: Double { line.length > 0 ? metres / line.length : 0 }
  var isDone: Bool { metres >= line.length }
  var here: LineSums.Point { line.at(metres) }

  init(_ line: LineSums) {
    self.line = line
    lasts = min(100, max(22, 24 + line.length / 1000 * 1.1))
    let speed = line.length / lasts
    far = min(7000, max(900, speed * 5))
    ahead = min(line.length / 4, max(120, speed * 2.2))
    heading = LineSums.bearing(line.at(0), line.at(max(1, ahead)))
  }

  /// `seconds` since the last one. A long wait, as when the phone was busy, isn’t made up for in one leap.
  mutating func step(_ seconds: Double) {
    guard seconds > 0, !isDone else { return }
    let dt = min(seconds, 0.1), left = (line.length - metres) / max(1, speed)
    pace += (min(1, max(0.12, left / 1.6)) - pace) * (1 - exp(-dt * 1.8))
    metres = min(line.length, metres + speed * pace * dt)
    let to = min(line.length, metres + ahead)
    // (at the very end there’s nothing ahead, so it goes on facing as it was)
    guard to - metres > ahead * 0.15 else { return }
    let turn = LineSums.wrap(LineSums.bearing(here, line.at(to)) - heading)
    heading = (heading + turn * (1 - exp(-dt * 1.5)) + 360).truncatingRemainder(dividingBy: 360)
  }
}

/// Where a camera is over the ground, so that one place can be come to gently from another.
struct Aloft: Equatable {
  var lat, lon: Double
  /// Metres off.
  var far: Double
  /// Degrees from north, and from straight down.
  var heading, pitch: Double

  /// `k` from 0, all this one, to 1, all the other.
  func to(_ b: Aloft, _ k: Double) -> Aloft {
    let k = min(1, max(0, k)), turn = LineSums.wrap(b.heading - heading)
    return Aloft(
      lat: lat + (b.lat - lat) * k, lon: LineSums.wrap(lon + LineSums.wrap(b.lon - lon) * k), far: exp(log(far) + (log(b.far) - log(far)) * k),
      heading: (heading + turn * k + 360).truncatingRemainder(dividingBy: 360), pitch: pitch + (b.pitch - pitch) * k)
  }
}

extension LineSums {
  /// All of it at once, tilted enough to see the ground. `wide`: how wide the picture is for its height. MapKit’s camera sees about
  /// thirty degrees from top to bottom, and words take some of that at the top and the foot.
  func whole(wide: Double, share: Double = 0.5) -> Aloft {
    let lats = points.map(\.lat), from = points[0].lon, lons = points.map { Self.wrap($0.lon - from) }
    let low = lats.min() ?? 0, high = lats.max() ?? 0, west = lons.min() ?? 0, east = lons.max() ?? 0, rad = Double.pi / 180, pitch = 35.0
    let up = (high - low) * 111_195, across = (east - west) * 111_195 * cos((low + high) / 2 * rad), sees = 2 * tan(15 * rad)
    let far = max(across / (sees * max(0.2, wide) * 0.62), up * cos(pitch * rad) / (sees * share), 800)
    return Aloft(lat: (low + high) / 2, lon: Self.wrap(from + (west + east) / 2), far: far, heading: 0, pitch: pitch)
  }
}
