import SwiftUI

/// Who’s to be answered: what’s unread, then what’s been seen. A letter’s thrown to one side to be archived and to the other to be binned, and the
/// rest close up where it was.
struct MailPage: View {
  private let paper: Paper
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ paper: Paper) { self.paper = paper }

  /// The lists that have letters in them: the rest are drawn as they are anywhere.
  private static let letters: Set<String> = ["known", "seen", "new", "rest"]

  var body: some View {
    PageScroll(paper) {
      ForEach(paper.parts) { part in
        if Self.letters.contains(part.id), case .list(let list) = part.what { LettersView(list: list) } else { PartView(part) }
      }
      if paper.hasMore { NewerLine() }
    }
    .animation(still ? nil : Animation.small, value: paper.parts)
  }
}

private struct LettersView: View {
  let list: ListPart
  @Environment(Native.self) private var native

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = list.title { PartTitle(title: title) }
      VStack(spacing: 0) {
        ForEach(Array(list.rows.enumerated()), id: \.element.id) { at, row in
          ThrownRow(row: row, isFirst: at == 0)
        }
        if let end = list.end {
          Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, Room.card)
          Button { native.press(end) } label: {
            Text(end.label)
              .font(.body.weight(.semibold))
              .foregroundStyle(Glow.words)
              .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
              .padding(.horizontal, Room.card)
              .contentShape(Rectangle())
          }
          .buttonStyle(Pressing(small: 0.985))
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .card()
    }
  }
}

/// Where a finger last was, and when, so that it’s known how fast it was going when it let go.
private final class Pace {
  private var x: CGFloat = 0
  private var at = Date.distantPast
  private(set) var speed: CGFloat = 0

  func moved(_ to: CGFloat) {
    let now = Date(), gap = now.timeIntervalSince(at)
    speed = gap > 0.1 || gap <= 0 ? 0 : (to - x) / CGFloat(gap)
    (x, at) = (to, now)
  }
  /// (a finger that’s stopped before it lets go isn’t throwing anything)
  var last: CGFloat { Date().timeIntervalSince(at) > 0.08 ? 0 : speed }
}

/// One letter. It’s under the finger all the way, and goes if it’s far enough across or quick enough; if not, it springs back.
private struct ThrownRow: View {
  let row: PaperRow
  let isFirst: Bool
  @State private var pulled: CGFloat = 0
  @State private var wide: CGFloat = 390
  @State private var gone = false
  @State private var thrown = 0
  @State private var asking: Act?
  @State private var asks = false
  @State private var pace = Pace()
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private static let far: CGFloat = 120
  private static let fast: CGFloat = 600

  private var isReady: Bool { abs(pulled) >= Self.far }
  /// (what’s behind it is this row’s to say, so the row itself has none)
  private var plain: PaperRow {
    var it = row
    it.right = nil
    it.left = nil
    return it
  }

  var body: some View {
    VStack(spacing: 0) {
      if !isFirst { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, Room.card + Room.lead + 12) }
      RowView(plain)
        .offset(x: pulled)
        .background { behind }
        .clipped()
        .contentShape(Rectangle())
        .gesture(SidePull(right: row.right != nil && !gone, left: row.left != nil && !gone, moved: { pull($0) }, ended: { letGo($0) }))
    }
    .frame(height: gone ? 0 : nil, alignment: .top)
    .clipped()
    .grows(row.href, corner: 20)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .sensoryFeedback(.impact(weight: .light), trigger: isReady) { _, now in now && !gone }
    .sensoryFeedback(.impact(weight: .medium), trigger: thrown)
    .modifier(Asking(act: asking ?? Act(id: row.id, label: ""), asks: $asks))
    .accessibilityActions {
      if let act = row.right { Button(act.label) { does(act) } }
      if let act = row.left { Button(act.label) { does(act) } }
    }
    .task(id: thrown) {
      // (if the page still has it, it wasn’t done: here it is again)
      guard thrown > 0 else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      guard !Task.isCancelled else { return }
      withAnimation(still ? .easeInOut(duration: 0.15) : Animation.small) { (gone, pulled) = (false, 0) }
    }
  }

  @ViewBuilder private var behind: some View {
    if pulled > 0, let act = row.right { side(act, .leading) } else if pulled < 0, let act = row.left { side(act, .trailing) }
  }

  private func side(_ act: Act, _ edge: Alignment) -> some View {
    let isBad = act.kind == .danger
    return ZStack(alignment: edge) {
      Rectangle().fill(isBad ? Glow.hex(0xc4333d) : Glow.accent).opacity(isReady ? 1 : 0.72)
      VStack(spacing: 2) {
        if let glyph = act.glyph { Glyph(glyph, size: 20) }
        Text(act.label).font(.caption.weight(.semibold)).lineLimit(1)
      }
      .foregroundStyle(isBad ? Color.white : Glow.onAccent)
      .scaleEffect(isReady ? 1.12 : 1)
      .animation(still ? nil : Animation.small, value: isReady)
      .padding(.horizontal, Room.card + 6)
    }
    .accessibilityHidden(true)
  }

  private func pull(_ x: CGFloat) {
    pace.moved(x)
    pulled = (x > 0 ? row.right : row.left) == nil ? 0 : x
  }

  @MainActor private final class Once { var isDone = false }
  private func letGo(_ x: CGFloat) {
    let speed = pace.last, goes = x != 0 && pulled != 0 && (isReady || abs(speed) > Self.fast && (speed > 0) == (pulled > 0))
    guard goes, let act = pulled > 0 ? row.right : row.left, act.sure == nil, act.off != true else {
      let act = goes ? (pulled > 0 ? row.right : row.left) : nil
      withAnimation(still ? .easeInOut(duration: 0.15) : Animation.small) { pulled = 0 }
      if let act { does(act) }
      return
    }
    withAnimation(.easeOut(duration: still ? 0.12 : 0.2)) { pulled = (pulled > 0 ? 1 : -1) * (wide + 20) }
    withAnimation(.easeInOut(duration: 0.26).delay(still ? 0.08 : 0.14)) { gone = true }
    thrown += 1
    // (once it’s closed up, so that the page taking it away moves nothing twice; and before that if they go somewhere else, or leave the app)
    let before = native.unsent, once = Once()
    native.unsent = {
      before?()
      guard !once.isDone else { return }
      once.isDone = true
      native.press(act)
    }
    Task {
      try? await Task.sleep(nanoseconds: 400_000_000)
      if !once.isDone { native.sendWritten() }
    }
  }

  private func does(_ act: Act) {
    if act.off == true { return }
    if act.sure != nil { (asking, asks) = (act, true) } else { native.press(act) }
  }
}
