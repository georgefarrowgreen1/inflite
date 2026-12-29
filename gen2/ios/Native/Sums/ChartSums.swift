import Foundation

/// A map a page has, with what’s on it (app/src/native/chart.ts).
struct ChartPart: Decodable, Equatable {
  /// Two numbers, on the page.
  struct Spot: Decodable, Equatable {
    var lat: Double
    var lon: Double
    init(from decoder: Decoder) throws {
      var two = try decoder.unkeyedContainer()
      lat = try two.decode(Double.self)
      lon = try two.decode(Double.self)
      guard abs(lat) <= 90, abs(lon) <= 180 else { throw DecodingError.dataCorruptedError(in: two, debugDescription: "Nowhere") }
    }
  }
  struct Line: Decodable, Equatable {
    var id: String
    var line: String
    var wide: Double
    var ink: String?
    var dash: String?
    var behind: Bool?
    var busy: Bool?
    var hold: Bool?
  }
  struct Point: Decodable, Equatable, Identifiable {
    var id: String
    var at: Spot
    var kind: String
    var label: String
    var n: Int?
    var glyph: String?
    var picked: Bool?
    var wrong: Bool?
    var moves: Bool?
  }
  struct Dot: Decodable, Equatable, Identifiable {
    var id: String
    var at: Spot
  }
  struct Look: Decodable, Equatable {
    var `is`: String
    var key: String?
    var at: Spot?
    var zoom: Double?
    var turn: Bool?
  }
  struct Me: Decodable, Equatable {
    var at: Spot
    var near: Double
    var course: Double?
  }
  var label: String
  var size: String
  var lines: [Line]
  var points: [Point]
  var dots: [Dot]?
  var view: Look
  var me: Me?
  var cursor: Spot?
  var chip: String?
  var taps: Bool?
  var picks: Bool?
  var acts: [Act]?
  var foot: [Part]?
}

enum ChartSums {
  /// How many metres a point of the screen is, at one of the page’s zooms: its land is in squares of 512, and each zoom halves them.
  static func metres(zoom: Double, lat: Double) -> Double { 40_075_016.7 * cos(lat * .pi / 180) / (512 * pow(2, zoom)) }
}
