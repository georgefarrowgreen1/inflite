import Foundation

/// What’s being written in a note or an email, a line at a time (app/src/native/lines.ts). It’s said back the same way.
struct WroteRun: Codable, Equatable {
  var t: String
  var b: Bool?
  var i: Bool?
  var u: Bool?
  var s: Bool?
  var code: Bool?
  var href: String?
}
struct WroteLine: Codable, Equatable {
  var k: String
  var deep: Int?
  var runs: [WroteRun]?
  /// Something the page has that can’t be written in: a picture, a table, a rule. It’s one mark in the text, and the page puts its own back.
  var thing: Int?
  var pic: String?
  var says: String?
}
struct WritePart: Codable, Equatable {
  var label: String
  var holds: String?
  var lines: [WroteLine]
}
/// Who it’s to: `label`’s field, the people already in it, and the ones who are like what’s typed.
struct PeoplePart: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var label: String
    var bad: Bool?
    var detail: String?
  }
  var label: String
  var items: [One]
  var value: String
  var options: [One]
  var error: String?
  var acts: [Act]?
}

/// What sort of line it is, and how far in.
struct LineMark: Equatable {
  var k = "text"
  var deep = 0
  var isList: Bool { k == "bullet" || k == "number" }
  var words: String { "\(k):\(deep)" }

  init(_ k: String = "text", _ deep: Int = 0) {
    self.k = k
    self.deep = k == "bullet" || k == "number" ? min(max(deep, 0), 5) : 0
  }
  init(words: String?) {
    let two = (words ?? "text").split(separator: ":")
    self.init(two.first.map(String.init) ?? "text", two.count > 1 ? Int(two[1]) ?? 0 : 0)
  }
}

/// The lines as one text with marks on it, and that text as lines again. How each mark looks is `WriteLook`’s.
enum WriteSums {
  static let line = NSAttributedString.Key("inflite.line"), number = NSAttributedString.Key("inflite.number"), href = NSAttributedString.Key("inflite.href")
  static let thing = NSAttributedString.Key("inflite.thing"), pic = NSAttributedString.Key("inflite.pic"), says = NSAttributedString.Key("inflite.says")
  static let bold = NSAttributedString.Key("inflite.b"), italic = NSAttributedString.Key("inflite.i"), under = NSAttributedString.Key("inflite.u")
  static let gone = NSAttributedString.Key("inflite.s"), code = NSAttributedString.Key("inflite.code")
  static let forms = [bold, italic, under, gone, code]
  static let kept = forms + [line, number, href, thing, pic, says]
  /// A break in the middle of a line, and what stands for a thing.
  static let soft = "\u{2028}", object = "\u{FFFC}"

  static func text(_ lines: [WroteLine]) -> NSMutableAttributedString {
    let all = NSMutableAttributedString(string: "")
    for (n, l) in lines.enumerated() {
      let mark = l.k == "thing" ? "thing:0" : LineMark(l.k, l.deep ?? 0).words
      if l.k == "thing" {
        var marks: [NSAttributedString.Key: Any] = [line: mark, thing: l.thing ?? 0]
        marks[pic] = l.pic
        marks[says] = l.says
        all.append(NSAttributedString(string: object, attributes: marks))
      }
      for r in l.runs ?? [] {
        var marks: [NSAttributedString.Key: Any] = [line: mark]
        for (key, on) in zip(forms, [r.b, r.i, r.u, r.s, r.code]) where on == true { marks[key] = true }
        marks[href] = r.href
        all.append(NSAttributedString(string: r.t.replacingOccurrences(of: "\n", with: soft), attributes: marks))
      }
      if n < lines.count - 1 { all.append(NSAttributedString(string: "\n", attributes: [line: mark])) }
    }
    return all
  }

  /// Every line’s place in the text, without its own end. There’s always one, if only an empty one.
  static func places(_ words: NSString) -> [NSRange] {
    var out: [NSRange] = [], at = 0
    while true {
      let end = words.range(of: "\n", range: NSRange(location: at, length: words.length - at))
      if end.location == NSNotFound {
        out.append(NSRange(location: at, length: words.length - at))
        return out
      }
      out.append(NSRange(location: at, length: end.location - at))
      at = end.location + 1
    }
  }
  /// A line’s mark is its first letter’s, or its own end’s. The last one, when there’s nothing in it, has neither: it’s `last`.
  static func mark(_ all: NSAttributedString, _ place: NSRange, last: LineMark) -> LineMark {
    guard place.location < all.length else { return last }
    let its = LineMark(words: all.attribute(line, at: place.location, effectiveRange: nil) as? String)
    return its.k == "thing" ? LineMark() : its
  }

  static func lines(_ all: NSAttributedString, last: LineMark) -> [WroteLine] {
    var out: [WroteLine] = []
    let words = all.string as NSString
    for place in places(words) {
      let its = mark(all, place, last: last)
      var runs: [WroteRun] = [], some = false
      func end() {
        out.append(WroteLine(k: its.k, deep: its.deep > 0 ? its.deep : nil, runs: runs))
        runs = []
        some = true
      }
      all.enumerateAttributes(in: place, options: []) { marks, range, _ in
        if let n = marks[thing] as? Int, words.substring(with: range).contains(object) {
          if !runs.isEmpty { end() }
          out.append(WroteLine(k: "thing", thing: n, pic: marks[pic] as? String, says: marks[says] as? String))
          some = true
          return
        }
        let on = forms.map { (marks[$0] as? Bool) == true ? true : nil }
        // (what a keyboard puts in for a picture it can’t send is nothing here)
        let t = words.substring(with: range).replacingOccurrences(of: soft, with: "\n").replacingOccurrences(of: object, with: "")
        guard !t.isEmpty else { return }
        var run = WroteRun(t: "", b: on[0], i: on[1], u: on[2], s: on[3], code: on[4], href: marks[href] as? String)
        if var before = runs.last {
          let was = before.t
          before.t = ""
          if before == run {
            runs[runs.count - 1].t = was + t
            return
          }
        }
        run.t = t
        runs.append(run)
      }
      if !runs.isEmpty || !some { end() }
    }
    return out
  }

  /// Which of a list each numbered line is: it starts again after anything that isn’t in the list.
  static func numbers(_ marks: [LineMark]) -> [Int] {
    var counts: [Int] = []
    var kinds: [String] = []
    return marks.map { m in
      guard m.isList else {
        counts = []
        kinds = []
        return 0
      }
      while counts.count > m.deep + 1 {
        counts.removeLast()
        kinds.removeLast()
      }
      while counts.count < m.deep + 1 {
        counts.append(0)
        kinds.append(m.k)
      }
      if kinds[m.deep] != m.k {
        kinds[m.deep] = m.k
        counts[m.deep] = 0
      }
      counts[m.deep] += 1
      return counts[m.deep]
    }
  }

  static func said(_ lines: [WroteLine]) -> String {
    let e = JSONEncoder()
    e.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    return (try? e.encode(lines)).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
  }
  /// The same but for what the page works out by itself, so that what comes back can be told from what was sent.
  static func key(_ lines: [WroteLine]) -> String {
    said(lines.map { l in
      var l = l
      l.pic = nil
      l.says = nil
      if l.deep == 0 { l.deep = nil }
      if l.k != "thing", l.runs == nil { l.runs = [] }
      return l
    })
  }

  /// What a line begins with, that makes it a list or a heading once there’s a space after it.
  static func begins(_ words: String) -> LineMark? {
    switch words {
    case "-", "*", "•": return LineMark("bullet")
    case "1.", "1)": return LineMark("number")
    case "#": return LineMark("heading")
    case "##": return LineMark("small")
    default: return nil
    }
  }
  /// Somewhere to go, out of what’s been typed for one.
  static func leads(_ typed: String) -> String? {
    let t = typed.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !t.isEmpty, t.rangeOfCharacter(from: .whitespacesAndNewlines) == nil else { return nil }
    let low = t.lowercased()
    if ["https://", "http://", "mailto:", "tel:"].contains(where: { low.hasPrefix($0) && t.count > $0.count }) { return t }
    if low.contains("://") || low.hasPrefix("javascript:") || low.hasPrefix("data:") { return nil }
    if t.contains("@") { return "mailto:\(t)" }
    return t.contains(".") ? "https://\(t)" : nil
  }
}
