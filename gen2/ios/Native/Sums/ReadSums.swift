import Foundation

/// The sums for a page that’s read off the web’s: a drawing’s moves, its colours, a day as it’s written, and what’s being typed. Pure, and tested.
enum DrawnSums {
  enum Move: Equatable {
    case move(Double, Double), line(Double, Double), curve(Double, Double, Double, Double, Double, Double), close
  }

  /// “M10 20L30 40C…Z”, as app/src/native/path.ts writes it: only those four. Anything else ends it there.
  static func moves(_ words: String) -> [Move] {
    var out: [Move] = [], numbers: [Double] = [], letter: Character?, digits = ""
    func number() {
      if let n = Double(digits), n.isFinite { numbers.append(n) }
      digits = ""
    }
    func done() {
      number()
      switch letter {
      case "M"?: if numbers.count == 2 { out.append(.move(numbers[0], numbers[1])) }
      case "L"?: if numbers.count == 2 { out.append(.line(numbers[0], numbers[1])) }
      case "C"?: if numbers.count == 6 { out.append(.curve(numbers[0], numbers[1], numbers[2], numbers[3], numbers[4], numbers[5])) }
      case "Z"?: out.append(.close)
      default: break
      }
      numbers = []
    }
    for c in words {
      switch c {
      case "M", "L", "C", "Z":
        done()
        letter = c
      case " ": number()
      case "0"..."9", ".", "-": digits.append(c)
      default:
        done()
        return out
      }
    }
    done()
    return out
  }

  struct Colour: Equatable {
    var red: Double
    var green: Double
    var blue: Double
    var much: Double
  }
  /// `#rrggbbaa`.
  static func colour(_ words: String) -> Colour? {
    guard words.hasPrefix("#"), words.count == 9, let n = UInt32(words.dropFirst(), radix: 16) else { return nil }
    func part(_ by: UInt32) -> Double { Double((n >> by) & 255) / 255 }
    return Colour(red: part(24), green: part(16), blue: part(8), much: part(0))
  }
  /// One colour, or the two it fades between from its top down.
  static func colours(_ words: String?) -> [Colour] { (words ?? "").split(separator: ">").prefix(2).compactMap { colour(String($0)) } }
}

/// A day, a time or both, as a field on the page has them. They mean what they say, wherever the phone is.
enum WrittenDate {
  private static let ways = ["date": "yyyy-MM-dd", "time": "HH:mm", "datetime-local": "yyyy-MM-dd'T'HH:mm"]
  private static func form(_ kind: String) -> DateFormatter? {
    guard let way = ways[kind] else { return nil }
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.calendar = Calendar(identifier: .gregorian)
    f.dateFormat = way
    return f
  }
  static func read(_ words: String, _ kind: String) -> Date? {
    // (a time may come with its seconds)
    let most = kind == "time" ? 5 : kind == "date" ? 10 : 16
    return form(kind)?.date(from: String(words.prefix(most)))
  }
  static func write(_ date: Date, _ kind: String) -> String { form(kind)?.string(from: date) ?? "" }
}

/// What’s typed goes to the page a letter at a time, and comes back a moment later. What comes back late mustn’t undo what’s been typed since.
struct Echo: Equatable {
  private var waits: [String] = []
  /// Nothing’s been sent that hasn’t come back.
  var isStill: Bool { waits.isEmpty }

  mutating func sent(_ words: String) {
    waits.append(words)
    if waits.count > 60 { waits.removeFirst(waits.count - 60) }
  }
  /// What the box should say now that the page says `words`: nil to leave it alone.
  mutating func came(_ words: String, over typed: String) -> String? {
    if let at = waits.lastIndex(of: words) {
      waits.removeFirst(at + 1)
      return nil
    }
    waits = []
    return words == typed ? nil : words
  }
  /// Whether all that was done to a long one was Return at its end, which may be the page’s to answer.
  static func isReturn(_ was: String, _ now: String) -> Bool { now == was + "\n" }
  /// No longer than the page takes, which counts as the web does: a face can be several.
  static func cut(_ words: String, to most: Int) -> String {
    var out = String(words.prefix(max(0, most)))
    while out.utf16.count > most, !out.isEmpty { out.removeLast() }
    return out
  }
}
