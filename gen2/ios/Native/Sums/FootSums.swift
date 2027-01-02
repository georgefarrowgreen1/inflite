import Foundation

/// What’s done with it all, kept within reach: a page’s one main button and what goes with it, over a soft edge above the menu or the keyboard.
struct FootActs {
  var rest: [Part]
  var acts: [Act]

  /// `sheet`: whatever’s last to press is at its foot, whether one stands out or not.
  init(_ parts: [Part], sheet: Bool = false) {
    rest = parts
    acts = []
    var mains = 0, at: Int?
    for (n, part) in parts.enumerated() {
      guard case .acts(let p) = part.what else { continue }
      let its = p.acts.filter { $0.kind == .go }.count
      mains += its
      if its > 0 || sheet { at = n }
    }
    guard let at, parts.count > 1, mains == 1 || sheet && mains == 0, case .acts(let last) = parts[at].what, last.acts.count <= 4 else { return }
    // (one that’s about what’s under a heading of its own stays there; and what’s chosen in a menu isn’t what’s done with it all)
    let isEnd = parts[(at + 1)...].allSatisfy { if case .say(let p) = $0.what { return p.runs == nil } else { return false } }
    guard isEnd || mains == 1 && !parts[..<at].contains(where: { if case .head = $0.what { return true } else { return false } }) else { return }
    let main = last.acts.filter { $0.kind == .go }, other = last.acts.filter { $0.kind != .go }
    if main.isEmpty || other.count < 2 || other.count == 2 && other.allSatisfy({ $0.glyph != nil && $0.sure == nil }) {
      acts = other + main
      rest.remove(at: at)
    } else {
      acts = main
      rest[at] = Part(id: parts[at].id, .acts(ActsPart(acts: other)))
    }
  }
}
