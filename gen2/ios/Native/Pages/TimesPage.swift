import SwiftUI

/// Times on one course, over its hills. Whoever’s chosen there is who they set off after, at the foot.
struct TimesPage: View {
  private let paper: Paper
  private let chase: ChaseBit?
  /// Before it, and after it.
  private let over: [Part]
  private let under: [Part]
  @State private var picked: String?

  init(_ paper: Paper) {
    self.paper = paper
    var chase: ChaseBit?, over: [Part] = [], under: [Part] = []
    for part in paper.parts {
      if case .studio(.chase(let p)) = part.what { chase = p } else if chase == nil { over.append(part) } else { under.append(part) }
    }
    self.chase = chase
    self.over = over
    self.under = under
  }

  var body: some View {
    StudioDark(light: [Glow.hex(0x1a1210)]) {
      if let chase, let act = StudioChase.chosen(chase, picked)?.act { StudioFoot { StudioAct(act: act.set, isRound: false) } }
    } inside: {
      PaperHead(title: paper.title, says: paper.says).padding(.top, 6)
      PartsLaid(parts: over)
      if let chase { StudioChase(part: chase, picked: $picked) }
      PaperParts(paper: paper, parts: under)
    }
    // (another course, or another week, and whom to go after there is another too)
    .onChange(of: chase?.says) { _, _ in picked = nil }
    .onChange(of: chase?.on) { _, _ in picked = nil }
  }
}
