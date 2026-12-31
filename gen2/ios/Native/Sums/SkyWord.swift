import Foundation

/// A sky in a word, for whoever has a page read to them and not shown. One it doesn’t know is left out, and never read as its name.
enum SkyWord {
  static func of(_ glyph: String?) -> String? {
    switch glyph {
    case "sun": return "Sunny"
    case "moon": return "Clear"
    case "part": return "Sun and cloud"
    case "cloud": return "Cloudy"
    case "rain": return "Rain"
    case "snow": return "Snow"
    case "storm": return "Storms"
    case "fog": return "Fog"
    default: return nil
    }
  }
  /// “Dentist, Rain, High 9°, low 3°”: what’s on that day, and how it’s to be. What isn’t known isn’t there.
  static func day(_ says: String, glyph: String?, high: String?, low: String?) -> String {
    let warmth = [high.map { "High \($0)" }, low.map { "\(high == nil ? "Low" : "low") \($0)" }]
    return ([says, of(glyph)] + warmth).compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
  }
}
