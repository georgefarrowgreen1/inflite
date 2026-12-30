import Foundation

/// How a note or a list read off the web’s page is laid out: its tools, its name, and each thing to tick as the one line it is. Nothing’s left out: what
/// isn’t known is a part like any other.
enum NoteSums {
  /// One thing to tick: its tick, its words to write in, and what else can be done with it.
  struct Line: Equatable {
    var tick: Flag
    var words: InputPart
    var id: String
    var acts: [Act]
  }
  enum Piece: Equatable {
    /// Whether it’s kept, then undo, redo and the rest.
    case tools(String?, [Act]), name(String, InputPart), line(Line), add(String, InputPart), part(Part)
  }

  static func pieces(_ parts: [Part]) -> [Piece] {
    var out: [Piece] = [], n = 0, named = false, grip: Act?
    func peek(_ at: Int) -> Part.What? { parts.indices.contains(at) ? parts[at].what : nil }
    while n < parts.count {
      let part = parts[n]
      if !named, case .say(let says) = part.what, says.quiet == true, case .acts(let its)? = peek(n + 1), its.acts.allSatisfy({ $0.glyph != nil }) {
        out.append(.tools(says.text, its.acts))
        n += 2
      } else if !named, case .acts(let its) = part.what, its.acts.allSatisfy({ $0.glyph != nil }) {
        out.append(.tools(nil, its.acts))
        n += 1
      } else if !named, case .input(let name) = part.what, name.label.hasPrefix("Name of the ") {
        out.append(.name(part.id, name))
        named = true
        n += 1
      } else if case .acts(let its) = part.what, its.acts.count == 1, isGrip(its.acts[0]), ticks(peek(n + 1)) != nil {
        // (the way to move the first of them is before it)
        grip = its.acts[0]
        n += 1
      } else if let tick = ticks(part.what), case .input(let words)? = peek(n + 1), words.label.hasPrefix("Change ") || words.label.hasPrefix("Done: ") {
        var line = Line(tick: tick, words: words, id: parts[n + 1].id, acts: grip.map { [$0] } ?? [])
        grip = nil
        n += 2
        if case .acts(let its)? = peek(n), its.acts.allSatisfy({ isGrip($0) || $0.label.hasPrefix("Take out ") }) {
          line.acts.append(contentsOf: its.acts.filter { !isGrip($0) })
          grip = its.acts.first { isGrip($0) }
          n += 1
        }
        out.append(.line(line))
      } else if case .input(let words) = part.what, words.label == "Add something" {
        out.append(.add(part.id, words))
        n += 1
      } else {
        out.append(.part(part))
        n += 1
      }
    }
    return out
  }

  /// What’s been typed in one of its lines.
  enum Typed: Equatable {
    case words(String)
    /// Return, and what the line says by then: a word may have been put right as it was pressed.
    case enter(String)
    /// Several lines at once, which were pasted: all of it, and each.
    case many(String, [String])
  }
  static func typed(_ now: String, over was: String) -> Typed {
    let now = now.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "[\r\u{2028}\u{2029}]", with: "\n", options: .regularExpression)
    guard now.contains("\n") else { return .words(now) }
    let joined = now.replacingOccurrences(of: "\n", with: "")
    // (pressed in the middle of the line, nothing else has changed)
    if now.utf16.count == joined.utf16.count + 1, now.hasSuffix("\n") || joined == was { return .enter(joined) }
    let each = now.components(separatedBy: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    return each.count > 1 ? .many(now, each) : .words(each.first ?? "")
  }

  private static func isGrip(_ act: Act) -> Bool { act.glyph == "grip" }
  private static func ticks(_ what: Part.What?) -> Flag? {
    guard case .list(let list)? = what, list.title == nil, list.rows.count == 1, let row = list.rows.first, row.detail == nil, row.href == nil else { return nil }
    return row.tick
  }
}

/// Which line is which, as they’re written in, ticked, moved and taken out: a line with the same words is the same one, and one whose words have just changed
/// is whichever was in its place. So the keyboard stays where it is, and a line that’s ticked glides to where it goes.
struct LineKeys: Equatable {
  private(set) var keys: [Int] = []
  private var words: [String] = []
  private var last = 0

  mutating func next(_ now: [String]) {
    guard now != words else { return }
    var free: [Int?] = keys, new = [Int?](repeating: nil, count: now.count)
    // (first where they were, since two may say the same)
    for n in now.indices where n < words.count && words[n] == now[n] { (new[n], free[n]) = (keys[n], nil) }
    for n in now.indices where new[n] == nil {
      if let at = words.indices.first(where: { free[$0] != nil && words[$0] == now[n] }) { (new[n], free[at]) = (keys[at], nil) }
    }
    for n in now.indices where new[n] == nil {
      if n < free.count, let had = free[n] { (new[n], free[n]) = (had, nil) } else {
        last += 1
        new[n] = last
      }
    }
    keys = new.compactMap { $0 }
    words = now
  }
}
