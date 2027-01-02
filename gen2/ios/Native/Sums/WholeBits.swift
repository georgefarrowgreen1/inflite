import Foundation

/// What’s over the whole screen, in a frame of its own, or only ever shown once, from `can.native` 14, the same as app/src/native/parts-whole.ts. What’s big is never in a paper: it’s handed over by its key, in pieces (`native.big`).
enum WholeMore: Equatable {
  case view(ViewedPart), ground(GroundPart), crop(CropPart), code(QrPart), secret(SecretPart), framed(FramedPart)

  static func read(_ kind: String, from decoder: Decoder) throws -> WholeMore? {
    switch kind {
    case "view": return .view(try ViewedPart(from: decoder).sound(decoder))
    case "ground": return .ground(try GroundPart(from: decoder).sound(decoder))
    case "crop": return .crop(try CropPart(from: decoder))
    case "qr": return .code(try QrPart(from: decoder))
    case "secret": return .secret(try SecretPart(from: decoder))
    case "framed": return .framed(try FramedPart(from: decoder))
    default: return nil
    }
  }
  /// The page goes with one of these that can’t be read: it’s all there is of it, or it’s shown once and never again.
  static let needed: Set<String> = ["view", "ground", "crop", "qr", "secret", "framed"]
}

extension Paper {
  /// Pictures, or a map: over everything, and not a sheet.
  var wholeScreen: (id: String, its: WholeMore)? {
    for part in parts {
      guard case .whole(let its) = part.what else { continue }
      switch its {
      case .view, .ground: return (part.id, its)
      default: continue
      }
    }
    return nil
  }
  /// It’s seen once, or it opens something: covered as the app’s left, and in no picture that iOS takes.
  var isOnce: Bool { parts.contains(where: \.isOnce) }
}

extension Part {
  /// It, or anything folded away or on a card in it.
  var isOnce: Bool {
    switch what {
    case .whole(.view(let v)): return v.once == true
    case .whole(.secret): return true
    case .fold(let p): return p.parts.contains(where: \.isOnce)
    case .card(let p): return p.parts.contains(where: \.isOnce)
    case .kit(.garage(let p)): return p.bikes.contains { $0.parts.contains(where: \.isOnce) }
    case .fits(let p): return (p.now + p.parts).contains(where: \.isOnce)
    default: return false
    }
  }
}

struct ViewedPart: Decodable, Equatable {
  enum State: String, Decodable { case lost, away }
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var text: String?
    var pic: String?
    var film: String?
    var state: State?
    var shape: Double?
    var quiet: Bool?
  }
  var items: [Item]
  var at: String
  var once: Bool?

  var index: Int { items.firstIndex { $0.id == at } ?? 0 }
  fileprivate func sound(_ decoder: Decoder) throws -> ViewedPart {
    guard items.contains(where: { $0.id == at }) else { throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "None of them’s the one it’s at")) }
    return self
  }
}

struct GroundPart: Decodable, Equatable {
  struct Line: Decodable, Equatable {
    var line: [[Double]]
    var runs: [[Int]]?
  }
  struct End: Decodable, Equatable {
    enum Kind: String, Decodable { case start, end, place }
    var at: [Double]
    var `is`: Kind
    var label: String
  }
  struct Key: Decodable, Equatable { var level: Int; var name: String }
  struct Stop: Decodable, Equatable { var i: Int; var title: String; var text: String? }
  var label: String
  var lines: [Line]
  var ends: [End]?
  var key: [Key]?
  var stops: [Stop]?

  /// A stretch of one line in one colour: 0 where how hard it was isn’t known. Each begins where the last ended, so there’s no gap.
  struct Run: Equatable { var line: Int; var from: Int; var to: Int; var level: Int }
  var drawn: [Run] {
    var all: [Run] = []
    for (n, line) in lines.enumerated() {
      var from = 0
      let last = line.line.count - 1
      for run in line.runs ?? [] where run[0] > from {
        all.append(Run(line: n, from: from, to: run[0], level: run[1]))
        from = run[0]
      }
      if from < last { all.append(Run(line: n, from: from, to: last, level: 0)) }
    }
    return all
  }
  fileprivate func sound(_ decoder: Decoder) throws -> GroundPart {
    func place(_ p: [Double]) -> Bool { p.count == 2 && abs(p[0]) <= 90 && abs(p[1]) <= 180 }
    let isSound = !lines.isEmpty && lines.allSatisfy { line in
      line.line.count > 1 && line.line.allSatisfy(place) && (line.runs ?? []).allSatisfy { $0.count == 2 && line.line.indices.contains($0[0]) && (1...7).contains($0[1]) }
    }
    let first = lines.first?.line.count ?? 0
    guard isSound, (ends ?? []).allSatisfy({ place($0.at) }), (stops ?? []).allSatisfy({ (0..<first).contains($0.i) }), (key ?? []).allSatisfy({ (0...7).contains($0.level) }) else {
      throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "It isn’t a line on a map"))
    }
    return self
  }
}

struct CropPart: Decodable, Equatable { var label: String; var pic: String }
struct QrPart: Decodable, Equatable { var label: String; var value: String }
struct SecretPart: Decodable, Equatable { var label: String; var value: String; var text: String? }
/// `night`: its colours are said for light and for dark (packages/ui/src/letter-night.ts), so it stands on the page itself.
struct FramedPart: Decodable, Equatable { var label: String; var key: String; var own: Bool?; var night: Bool?; var pictures: Bool? }

// MARK: - A finger

enum WholeSums {
  /// How far something that’s been pulled down has gone, 0 to 1: what’s behind shows through by it.
  static func gone(_ pulled: Double, high: Double) -> Double { min(1, max(0, pulled) / max(1, high * 0.5)) }
  /// How large it is then.
  static func size(_ pulled: Double, high: Double) -> Double { 1 - 0.35 * gone(pulled, high: high) }
  /// Let go of there, and as fast as that: it’s put away.
  static func shuts(_ pulled: Double, speed: Double) -> Bool { pulled > 110 || pulled > 24 && speed > 700 }

  /// Which to let go of for room, by when each was last wanted: never the one they’re at, and then those wanted longest ago.
  static func spare(_ wanted: [String: Int], at: String?, most: Int) -> [String] {
    let kept = at.map { wanted[$0] != nil } == true ? 1 : 0
    let rest = wanted.filter { $0.key != at }.sorted { $0.value > $1.value }.map(\.key)
    return Array(rest.dropFirst(max(0, most - kept)))
  }

  /// The stop nearest a finger, in points on the screen, or nil where it’s nowhere near the line. Where a line comes back over itself it’s the one nearest along it to where the finger was.
  static func stop(at finger: (x: Double, y: Double), in places: [(x: Double, y: Double)], was: Int?, reach: Double) -> Int? {
    var best: (i: Int, far: Double)?
    for (i, p) in places.enumerated() {
      let dx = p.x - finger.x, dy = p.y - finger.y
      let away = (dx * dx + dy * dy).squareRoot()
      guard away <= reach else { continue }
      let along = was.map { Double(abs(i - $0)) / Double(max(1, places.count)) * reach } ?? 0
      let far = away + along
      if best == nil || far < best!.far { best = (i, far) }
    }
    return best?.i
  }

  // MARK: The part of a picture to keep

  /// Where its middle is from the window’s, as shares of the window, how close it is, and how many quarter turns.
  struct Crop: Equatable {
    var x = 0.0
    var y = 0.0
    var near = 1.0
    var turn = 0
    static let nearest = 4.0

    /// How many windows across and down the picture is, before it’s come closer to.
    static func sides(wide: Double, high: Double, turn: Int) -> (wide: Double, high: Double) {
      let short = max(1, min(wide, high)), across = wide / short, down = high / short
      return turn % 2 == 0 ? (across, down) : (down, across)
    }
    /// Never past its own edge.
    func within(wide: Double, high: Double) -> Crop {
      var its = self
      its.near = min(Self.nearest, max(1, near))
      let sides = Self.sides(wide: wide, high: high, turn: turn)
      let a = (sides.wide * its.near - 1) / 2, b = (sides.high * its.near - 1) / 2
      its.x = min(a, max(-a, x))
      its.y = min(b, max(-b, y))
      return its
    }
    /// What’s in the middle stays there.
    func closer(_ to: Double) -> Crop {
      var its = self
      its.near = min(Self.nearest, max(1, to))
      its.x = x * its.near / near
      its.y = y * its.near / near
      return its
    }
    func turned() -> Crop { Crop(x: -y, y: x, near: near, turn: (turn + 1) % 4) }
    /// As the page takes it: where the square begins as a share of the turned picture’s width and height, its side as a share of the shorter, and the turns.
    func said(wide: Double, high: Double) -> String {
      let sides = Self.sides(wide: wide, high: high, turn: turn)
      let left = min(1, max(0, 0.5 - (x + 0.5) / near / sides.wide)), top = min(1, max(0, 0.5 - (y + 0.5) / near / sides.high))
      func six(_ n: Double) -> String { String(format: "%.6f", locale: Locale(identifier: "en_US_POSIX"), n) }
      return "\(six(left)),\(six(top)),\(six(1 / near)),\(turn)"
    }
  }
}

// MARK: - What comes in pieces

/// A picture, a film or a letter, as its pieces come. Anything out of order, or more than was said, and it’s lost.
struct BigPieces: Equatable {
  enum Sort: String { case pic, film, letter }
  static func most(_ sort: Sort) -> Int {
    switch sort {
    case .pic: return 12_000_000
    case .film: return 400_000_000
    case .letter: return 9_000_000
    }
  }
  /// As many bytes as come at a time.
  static let piece = 600_000
  enum Next: Equatable { case first, more, all, lost }

  let sort: Sort
  private(set) var had = 0
  private(set) var whole = 0
  init(_ sort: Sort) { self.sort = sort }

  mutating func take(at: Int, whole: Int, count: Int) -> Next {
    guard whole > 0, whole <= Self.most(sort), count > 0, count <= Self.piece, at == had, at == 0 || whole == self.whole, at + count <= whole else { return .lost }
    self.whole = whole
    had += count
    return had == whole ? .all : at == 0 ? .first : .more
  }
  /// A film is one that was handed over, or an address of InFlite’s own: never one anywhere else.
  static func address(_ film: String) -> String? { film.hasPrefix("/") && !film.hasPrefix("//") && !film.contains("\\") && !film.contains("..") ? film : nil }
}

// MARK: - A letter

/// What somebody’s letter may do in its frame, which is nothing but be read. It’s been cleaned twice before it comes here (services/mail/src/clean.ts, packages/ui/src/more/letter-body.ts), and none of this goes by that.
enum LetterRules {
  /// Before anything else in it, so nothing in the letter is read without it.
  static func policy(pictures: Bool) -> String {
    "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:\(pictures ? " https:" : ""); font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; media-src 'none'; base-uri 'none'; form-action 'none'"
  }
  /// For WebKit itself, whatever the page says: nothing from anywhere, or only pictures, and no cookie with one.
  static func blocks(pictures: Bool) -> String {
    let none = #"{"trigger":{"url-filter":"^[a-z][a-z0-9+.-]*://"},"action":{"type":"block"}},{"trigger":{"url-filter":"^blob:"},"action":{"type":"block"}}"#
    let some = #",{"trigger":{"url-filter":"^https://","resource-type":["image"]},"action":{"type":"ignore-previous-rules"}},{"trigger":{"url-filter":"^https://"},"action":{"type":"block-cookies"}}"#
    return "[\(none)\(pictures ? some : "")]"
  }
  /// The frame goes nowhere, however it’s asked: only what the app itself puts in it, once each time.
  static func goes(_ url: URL?, isOurs: Bool, isMain: Bool, isPressed: Bool) -> Bool { isOurs && isMain && !isPressed && url?.absoluteString == "about:blank" }
  /// A link that was pressed: a web page somewhere with a name, and nobody’s password in it.
  static func link(_ url: URL?) -> String? {
    guard let url, let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http", url.user == nil, url.password == nil, let host = url.host, host.contains("."), url.absoluteString.count <= 4000 else { return nil }
    return url.absoluteString
  }

  static let tallest = 24_000.0
  /// It’s put in again that often if it brings its page down. One that always does isn’t tried for ever.
  static let falls = 2
  /// How much larger its words are than it says, by the size they’ve chosen. One with a look of its own was made to one width, and comes apart if they’re much larger.
  static func larger(_ size: Double, own: Bool) -> Int { Int((min(own ? 4 : 1.6, max(0.8, size / 17)) * 100).rounded()) }
  /// As tall as what’s in it now. (A long letter can have a hundred pictures, each of which makes it taller as it comes) One that still grows after all that is growing by its own frame: it’s left as it is.
  static func tall(was: Double, now: Double, times: Int) -> Double {
    guard now.isFinite, now > 0 else { return was }
    if times > 400, now > was { return was }
    return min(tallest, max(24, now.rounded(.up)))
  }

  /// The whole of what’s put in the frame. `own`: only somebody’s writing, on the app’s own page. `night`: one with a look of its own whose colours are said for both, on the page as well. Either turns with the phone by itself, and isn’t put in again for it. Any other’s on white paper, as it was made to be.
  static func document(_ body: String, own: Bool, night: Bool = false, pictures: Bool, size: Double, label: String, turn: Int = 0) -> String {
    let scheme = own || night ? "light dark" : "light"
    let words = own ? "CanvasText" : night ? "light-dark(#1b1d28,#f2f2f5)" : "#1b1d28", links = own ? "LinkText" : night ? "light-dark(#0b57d0,#8ab4f8)" : "#0b57d0"
    // (what was white paper is the page: Room.ground. And a dark mark on nothing, as many a firm’s is, has a thin light edge to be seen by)
    let ground = night ? ":root{--ifl-ground:light-dark(#f3f3f7,#000)}#m{padding:4px 20px}@media (prefers-color-scheme:dark){img{filter:drop-shadow(0 0 1px rgba(255,255,255,.55))}}" : ""
    let css = """
      :root{color-scheme:\(scheme)}\(ground)html{background:\(own || night ? "transparent" : "#fff");-webkit-text-size-adjust:\(larger(size, own: own))%;overflow-x:hidden}
      body{margin:0;padding:\(own || night ? "0" : "14px");box-sizing:border-box;color:\(words);font:17px/1.5 -apple-system,system-ui,sans-serif;overflow-wrap:break-word;word-break:break-word}
      #m{position:relative;overflow-x:auto;overflow-y:hidden;contain:paint}#m>:first-child{margin-top:0}#m>:last-child{margin-bottom:0}img{max-width:100%;height:auto}pre{white-space:pre-wrap}a,img{-webkit-touch-callout:none!important}a{color:\(links)}
      @media (prefers-color-scheme:dark){#m{--own:CanvasText}}
      blockquote{margin:0 0 0 4px;padding-left:12px;border-left:2px solid color-mix(in srgb,currentColor 25%,transparent)}
      .ifl-f .ifl-w{width:auto!important;min-width:0!important;max-width:100%!important}.ifl-f table{max-width:100%!important}.ifl-f table.ifl-w{width:100%!important;table-layout:auto!important}.ifl-f :is(td,th,col):not([width$="%"],[style*="%"]){width:auto!important}.ifl-f td,.ifl-f th{min-width:0!important}.ifl-f [nowrap]{white-space:normal!important}
      .ifl-p{display:inline-block;padding:2px 8px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:8px;opacity:.8}
      .ifl-q{min-height:44px;display:flex;align-items:center;font-weight:600;cursor:default}
      """
    let head = #"<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="\#(policy(pictures: pictures))"><meta http-equiv="x-dns-prefetch-control" content="off"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=4"><title>\#(plain(label))</title><style>\#(css)</style></head>"#
    // (its name’s how the app knows that what’s in the frame is the letter, and not the nothing that was there before it)
    return "\(head)<body id=\"ifl-letter\" data-turn=\"\(turn)\">\(body)</body></html>"
  }
  static func plain(_ text: String) -> String {
    text.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;").replacingOccurrences(of: "\"", with: "&quot;")
  }
}
