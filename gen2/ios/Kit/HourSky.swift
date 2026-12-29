// The sky of an hour, for whatever can’t draw the lake itself: the widgets, a ride on the lock screen, the share sheet, and the
// first and the offline screens. Only colours, so it’s tested without a phone. SkyPicture draws it.
import Foundation

struct HourSky: Equatable {
  /// Red, green and blue, from nothing to one.
  struct Shade: Equatable {
    var red, green, blue: Double
    init(_ red: Double, _ green: Double, _ blue: Double) { (self.red, self.green, self.blue) = (red, green, blue) }
    init(hex: UInt32) { self.init(Double((hex >> 16) & 0xff) / 255, Double((hex >> 8) & 0xff) / 255, Double(hex & 0xff) / 255) }

    func mixed(_ to: Shade, _ much: Double) -> Shade {
      Shade(red + (to.red - red) * much, green + (to.green - green) * much, blue + (to.blue - blue) * much)
    }
    /// How light it looks, as contrast is worked out.
    var light: Double {
      func plain(_ c: Double) -> Double { c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
      let r: Double = plain(red) * 0.2126, g: Double = plain(green) * 0.7152, b: Double = plain(blue) * 0.0722
      return r + g + b
    }
  }

  /// From the top of the sky down to where it meets the land. White words can be read on every one.
  var sky: [Shade]
  var hill: Shade
  var water: Shade
  /// Stars, from none to all of them.
  var stars: Double

  /// `up` and `down`: sunrise and sunset, by the same clock as `hour`. `weather`: InFlite’s word for the hour, when it’s known.
  static func at(_ hour: Double, up: Double, down: Double, weather: String? = nil) -> HourSky {
    // Hours of sun behind or ahead, whichever’s fewer. Below nothing it’s down.
    var sun = -12.0
    for turn in [-24.0, 0, 24] { sun = max(sun, min(hour + turn - up, down - hour - turn)) }
    var now = stands[0].1
    for (a, b) in zip(stands, stands.dropFirst()) where sun > a.0 {
      now = sun >= b.0 ? b.1 : a.1.mixed(b.1, (sun - a.0) / (b.0 - a.0))
    }
    switch weather {
    case "cloud", "fog": return now.dulled(0.6, 0.92)
    case "rain", "storm": return now.dulled(0.78, 0.78)
    case "snow": return now.dulled(0.7, 1)
    default: return now
    }
  }

  /// When the sky’s not known, sunrise and sunset by the time of year, near enough for a colour.
  static func usual(_ day: Int) -> (up: Double, down: Double) {
    let winter = cos(Double(day + 10) / 365.25 * 2 * .pi)
    return (6.4 + 1.6 * winter, 18.4 - 2.4 * winter)
  }

  /// The sky now, or then, by a calendar’s clock.
  static func at(_ time: Date, sunrise: Date? = nil, sunset: Date? = nil, weather: String? = nil, zone: TimeZone = .current) -> HourSky {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    let start = calendar.startOfDay(for: time)
    let hour: (Date) -> Double = { $0.timeIntervalSince(start) / 3600 }
    if let sunrise, let sunset, sunset > sunrise { return at(hour(time), up: hour(sunrise), down: hour(sunset), weather: weather) }
    let usual = usual(calendar.ordinality(of: .day, in: .year, for: time) ?? 80)
    return at(hour(time), up: usual.up, down: usual.down, weather: weather)
  }

  /// Enough for someone to notice.
  func differs(from was: HourSky) -> Bool {
    let now: [Shade] = sky + [hill, water], before: [Shade] = was.sky + [was.hill, was.water]
    for (a, b) in zip(now, before) {
      let red: Double = abs(a.red - b.red), green: Double = abs(a.green - b.green), blue: Double = abs(a.blue - b.blue)
      if red + green + blue > 0.12 { return true }
    }
    return false
  }

  private func mixed(_ to: HourSky, _ much: Double) -> HourSky {
    let between: [Shade] = zip(sky, to.sky).map { (a: Shade, b: Shade) -> Shade in a.mixed(b, much) }
    return HourSky(sky: between, hill: hill.mixed(to.hill, much), water: water.mixed(to.water, much), stars: stars + (to.stars - stars) * much)
  }

  /// Under cloud: towards a blue-grey of the same lightness, and never a flat grey.
  private func dulled(_ much: Double, _ light: Double) -> HourSky {
    func dull(_ c: Shade) -> Shade {
      let grey: Double = c.red * 0.3 + c.green * 0.5 + c.blue * 0.2
      let to = c.mixed(Shade(grey * 0.86, grey * 0.98, min(1, grey * 1.24)), much)
      return Shade(to.red * light, to.green * light, to.blue * light)
    }
    return HourSky(sky: sky.map(dull), hill: dull(hill), water: dull(water), stars: stars * (1 - much))
  }

  private static func stand(_ sky: [UInt32], hill: UInt32, water: UInt32, stars: Double) -> HourSky {
    HourSky(sky: sky.map { Shade(hex: $0) }, hill: Shade(hex: hill), water: Shade(hex: water), stars: stars)
  }
  /// Night, dusk, the sun going down, the last of the gold, and day: how many hours of sun there are, and the sky then.
  private static let stands: [(Double, HourSky)] = [
    (-2.0, stand([0x0e1638, 0x18265a, 0x25397a, 0x2f4a8c], hill: 0x0b1024, water: 0x101a3e, stars: 1)),
    (-1.0, stand([0x211c4c, 0x46306f, 0x7a4384, 0xa04c7c], hill: 0x17112a, water: 0x2c1f47, stars: 0.5)),
    (0, stand([0x3f3070, 0x764280, 0xa0486c, 0xab4d3a], hill: 0x35191f, water: 0x55293a, stars: 0)),
    (1.2, stand([0x3b4688, 0x6b5490, 0x8d5277, 0x965441], hill: 0x4a2c28, water: 0x5a3b44, stars: 0)),
    (3.0, stand([0x1b4f94, 0x225aa0, 0x2a65a6, 0x326c9f], hill: 0x25405a, water: 0x1d5470, stars: 0)),
  ]
}
