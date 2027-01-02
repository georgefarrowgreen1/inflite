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
