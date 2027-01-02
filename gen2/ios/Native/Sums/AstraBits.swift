import Foundation

/// What a page of Astra’s begins with: a picture of its world, with the page’s own name large over the foot of it. app/src/native/parts-astra.ts says each of these.
struct WorldPart: Decodable, Equatable {
  /// How far something is that’s on its way: 0 to 1, or nobody knows.
  enum Going: Equatable { case some(Double), unknown }

  var title: String
  var text: String?
  var low: Bool?
  var going: Going?

  private enum Keys: String, CodingKey { case title, text, low, going }

  init(title: String, text: String? = nil, low: Bool? = nil, going: Going? = nil) {
    self.title = title
    self.text = text
    self.low = low
    self.going = going
  }
  init(from decoder: Decoder) throws {
    let its = try decoder.container(keyedBy: Keys.self)
    title = try its.decode(String.self, forKey: .title)
    text = try its.decodeIfPresent(String.self, forKey: .text)
    low = try its.decodeIfPresent(Bool.self, forKey: .low)
    if let part = try? its.decodeIfPresent(Double.self, forKey: .going) { going = .some(min(1, max(0, part))) } else if (try? its.decodeIfPresent(Bool.self, forKey: .going)) == true { going = .unknown }
  }
}

/// What they’re riding with, and what’s true of each just now.
struct JoinedPart: Decodable, Equatable {
  struct Row: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var end: String
    /// A green dot, or an empty one.
    var on: Bool?
    var press: String?
    var off: Bool?
    /// Its bike’s colour, #rrggbb.
    var bike: String?
    var said: String
    var acts: [Act]?
  }
  var items: [Row]
}

enum AstraSums {
  /// `#rrggbb` as a number, or nil if it isn’t one.
  static func ink(_ text: String?) -> UInt32? {
    guard let text, text.count == 7, text.hasPrefix("#") else { return nil }
    return UInt32(text.dropFirst(), radix: 16)
  }
}

/// Where a page that begins with Astra’s world has its name. With the picture there it’s large over the foot of it; with none (it hasn’t come, it can’t, or they’ve asked for nothing sheer) it’s near the top as any page’s is, so that there’s never an empty gap over the words.
enum WorldSums {
  static let most = 236.0, low = 110.0, least = 15.0, bare = 10.0
  /// How far over the page’s own top the picture begins: under the clock and the corner’s buttons, and as far again, for a page that’s pulled down.
  static let over = 130.0

  /// How far down the name is from under the corner’s buttons. `tall` is the whole screen and `edge` what the clock takes of it: on a shorter one it’s higher, so that what’s to be pressed under a road’s hills is whole over Ride. `more` is what its words take over a line of each.
  static func top(hasPicture: Bool, isLow: Bool, tall: Double, edge: Double, more: Double = 0) -> Double {
    guard hasPicture else { return bare }
    return min(isLow ? low : most, max(least, tall - edge - 632 - max(0, more)))
  }
  /// How much smaller a short name is, to be on one line: down to what a long one has, and no more.
  static func scale(wide: Double, room: Double) -> Double { wide > room ? max(0.7, room / wide) : 1 }
  /// How many lines some words take, by how wide each is.
  static func lines(_ words: [Double], space: Double, room: Double) -> Int {
    var count = 1, along = 0.0
    for word in words {
      if along > 0, along + space + word > room {
        count += 1
        along = word
      } else { along += (along > 0 ? space : 0) + word }
    }
    return count
  }
  /// Whether the page goes down for a picture that’s come since it was first seen: only at once, and not under a finger or what’s being typed.
  static func comes(after seconds: Double, isTouched: Bool) -> Bool { seconds < 1.5 && !isTouched }
  static func high(top: Double) -> Double { over + top + 88 }
  /// From where to where the picture goes, as parts of it: by the same much round the name wherever that is, so it’s read as easily on any screen.
  static func fade(top: Double) -> (from: Double, to: Double) { ((over + top - 94) / high(top: top), (over + top + 56) / high(top: top)) }
  /// Whether the clock and the corner’s buttons are white: only over the picture itself, and not once words are scrolled up under them.
  static func isOver(hasPicture: Bool, isScrolled: Bool) -> Bool { hasPicture && !isScrolled }
}

extension Paper {
  /// It begins with its world, which has its name on it: so there’s none beside Back.
  var hasWorld: Bool { parts.contains { if case .deep(.world) = $0.what { true } else { false } } }
  /// A ride that’s only being set up. There’s nothing to lose by going anywhere else from it, so it has the menu; one that’s been begun is left by its own buttons.
  var setsUpRide: Bool {
    guard at == FrameSums.world, hasWorld else { return false }
    return parts.contains { part in
      if part.id == "foot", case .acts(let its) = part.what { return its.acts.contains { $0.id == "ride" } }
      return false
    }
  }
}
