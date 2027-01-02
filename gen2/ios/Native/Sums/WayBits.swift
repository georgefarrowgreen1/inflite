import Foundation

/// What signing in, and every page that’s open to anybody, is made of. The same in app/src/native/parts-wayin.ts.
enum WayMore: Equatable {
  case frame(WayFrame), code(WayCode), loud(WayLoud), secret(WaySecret), verdict(WayVerdict), told(WayTold)

  static func read(_ kind: String, from decoder: Decoder) throws -> WayMore? {
    switch kind {
    case "way": return .frame(try WayFrame(from: decoder))
    case "scan": return .code(try WayCode(from: decoder))
    case "loud": return .loud(try WayLoud(from: decoder))
    case "keep": return .secret(try WaySecret(from: decoder))
    case "verdict": return .verdict(try WayVerdict(from: decoder))
    case "told": return .told(try WayTold(from: decoder))
    default: return nil
    }
  }
}

/// First on each of them, and what makes it one.
struct WayFrame: Codable, Equatable {
  enum Kind: String, Codable { case step, words }
  var kind: Kind
  /// Which it is, so that the next one’s known to be another.
  var step: String
  /// How it’s left: the glass button at the top.
  var back: Act?
  /// Its buttons, the one that stands out first, and the quieter ones under them.
  var foot: [Act]?
  var links: [Act]?

  private enum CodingKeys: String, CodingKey { case kind = "is", step, back, foot, links }
}

/// A code for another device to look at, a line at a time. One that isn’t whole would be a picture of nothing, so it isn’t read.
struct WayCode: Codable, Equatable {
  var rows: [String]
  var says: String

  init(rows: [String], says: String) {
    self.rows = rows
    self.says = says
  }
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    rows = try c.decode([String].self, forKey: .rows)
    says = try c.decode(String.self, forKey: .says)
    guard Self.isWhole(rows) else { throw DecodingError.dataCorruptedError(forKey: .rows, in: c, debugDescription: "that isn’t a code") }
  }
  static func isWhole(_ rows: [String]) -> Bool {
    let n = rows.count
    return n >= 21 && n <= 177 && (n - 17) % 4 == 0 && rows.allSatisfy { row in row.count == n && row.allSatisfy { $0 == "1" || $0 == "0" } }
  }
  /// The dark squares, as how far along and how far down each run of them is, and how many.
  var runs: [(x: Int, y: Int, long: Int)] {
    var out: [(x: Int, y: Int, long: Int)] = []
    for (y, row) in rows.enumerated() {
      var from: Int?
      for (x, one) in row.enumerated() {
        if one == "1" { if from == nil { from = x } } else if let start = from {
          out.append((start, y, x - start))
          from = nil
        }
      }
      if let start = from { out.append((start, y, row.count - start)) }
    }
    return out
  }
}

/// A few letters or figures, to be read out or typed on something else.
struct WayLoud: Codable, Equatable {
  var label: String
  var text: String
}
/// What opens the account, shown this once.
struct WaySecret: Codable, Equatable {
  var label: String
  var text: String
  var hint: String?
}
struct WayVerdict: Codable, Equatable {
  enum State: String, Codable { case fine, trouble, down, some, works, unknown }
  var state: State
  var title: String
  var text: String?
}
struct WayTold: Codable, Equatable {
  struct Item: Codable, Equatable, Identifiable {
    var id: String
    var title: String
    var text: String
  }
  var items: [Item]
}

extension Paper {
  /// It’s one of these, and this is what’s round it.
  var way: WayFrame? {
    for part in parts { if case .way(.frame(let its)) = part.what { return its } }
    return nil
  }
  /// What’s on it.
  var wayParts: [Part] { parts.filter { if case .way(.frame) = $0.what { false } else { true } } }
  /// For whoever’s in, it’s a page of theirs like any other: what’s round it goes at its foot, and the way back’s the app’s own.
  var wayInside: Paper {
    guard let way else { return self }
    var its = self
    its.parts = wayParts
    let acts: [Act] = (way.foot ?? []) + (way.links ?? [])
    if !acts.isEmpty { its.parts.append(Part(id: "foot", .acts(ActsPart(acts: acts)))) }
    return its
  }
}

/// What a paper may have on it with nobody signed in. The web page says the same of itself (`WAY_ONLY`), and this is so that nothing else is taken, whatever it says.
enum WayRule {
  static func allows(_ paper: Paper) -> Bool {
    paper.at == NativePaths.wayIn && paper.hero == nil && paper.up == nil && paper.menu == nil && paper.parts.allSatisfy { allows($0) }
  }
  private static func allows(_ part: Part) -> Bool {
    switch part.what {
    case .say, .head, .note, .input, .choose, .acts, .code, .way: return true
    // (no faces and no pictures: there’s nobody here for them to be of)
    case .list(let its): return its.rows.allSatisfy { $0.face == nil && $0.pic == nil && $0.href == nil && $0.acts == nil && $0.left == nil && $0.right == nil && $0.turn == nil }
    default: return false
    }
  }
}

/// What’s typed on the way in. It’s in the field itself and nowhere else here: not among what’s half written (Drafts), nor in what waits for a page that isn’t there yet.
enum WayTyping {
  /// An address has no capitals that anybody meant.
  static func isAddress(_ part: InputPart) -> Bool { ["email", "url"].contains(part.kind) }
  /// Six figures, a key that’s typed as it’s written, a password, several lines, or a word or two.
  enum Look: Equatable { case digits, key, password, long, line }

  static func look(_ part: InputPart) -> Look {
    if part.plain == true { return .key }
    if part.kind == "password" { return .password }
    if part.keys == "numeric" || part.fill == "one-time-code" { return .digits }
    return part.kind == "long" ? .long : .line
  }
  /// What the field’s to have in it now the page has said something new of it. Nothing: it stays as it is. `since`: how long ago something was typed, as what’s said may be from before that.
  static func takes(_ part: InputPart, over typed: String, since: Double) -> String? {
    // (there’s something in it, which only this has)
    if part.typed == true || part.value == typed { return nil }
    return since < settles ? nil : part.value
  }
  /// How long what the page says of a field may be from before the last letter typed there. After that it’s what’s so, and if the field’s been emptied there it’s emptied here.
  static let settles = 1.0
  /// What was typed, as it’s kept: Return isn’t a part of it, but where there are lines. `enters`: it was pressed.
  static func put(_ words: String, _ part: InputPart) -> (words: String, enters: Bool) {
    let look = look(part)
    var out = words, enters = false
    if look != .long, out.contains(where: \.isNewline) {
      // (a key that’s pasted may be on two lines. Only one at the very end is somebody pressing it)
      enters = out.last?.isNewline == true && !out.dropLast().contains(where: \.isNewline)
      out = out.split(whereSeparator: \.isNewline).joined(separator: " ")
    }
    if look == .digits { out = String(out.filter { $0.isASCII && $0.isNumber }.prefix(6)) }
    if let most = part.most { out = Echo.cut(out, to: most) }
    return (out, enters)
  }
  /// How a key’s read out: a letter at a time, and a rest between its groups.
  static func spelled(_ text: String) -> String {
    text.split(whereSeparator: { $0 == "-" || $0 == " " }).map { $0.map(String.init).joined(separator: " ") }.joined(separator: ", ")
  }
}
