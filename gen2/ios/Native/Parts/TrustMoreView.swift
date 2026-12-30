import SwiftUI

/// A part of the pages for jobs, what Ask remembers and what it checked, drawn. `id` is the part’s, for what’s pressed.
struct TrustMoreView: View {
  let part: TrustMore
  let id: String

  var body: some View {
    switch part {
    case .ticks(let p): TrustTicksView(part: p)
    case .rota(let p): TrustRotaView(part: p)
    case .likes(let p): TrustLikesView(part: p)
    case .jot(let p): TrustJotView(part: p, id: id)
    case .asked(let p): TrustAskedView(part: p)
    case .chosen(let p): TrustChosenView(part: p)
    case .looked(let p): TrustLookedView(part: p)
    }
  }
}

/// A line with the point of it picked out.
struct TrustText: View {
  let words: [TrustWord]

  private var said: AttributedString {
    words.reduce(into: AttributedString()) { all, word in
      var run = AttributedString(word.t)
      if word.on == true {
        run.foregroundColor = Glow.words
        run.inlinePresentationIntent = .stronglyEmphasized
      }
      all.append(run)
    }
  }

  var body: some View {
    Text(said)
      .font(.body.weight(.medium))
      .tracking(-0.2)
      .foregroundStyle(Ink.main)
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
  }
}

/// Behind what waits for them, and what was found: the page’s own paper, with a little warmth in its corner.
struct TrustWarm: ViewModifier {
  var corner: CGFloat = 26
  @Environment(\.colorScheme) private var scheme

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: corner, style: .continuous)
    let warm: Color = Glow.accent.opacity(scheme == .dark ? 0.2 : 0.26)
    content
      .background(LinearGradient(colors: [warm, warm.opacity(0)], startPoint: .topLeading, endPoint: UnitPoint(x: 0.75, y: 0.8)), in: shape)
      .background(Room.paper, in: shape)
      .clipShape(shape)
      .environment(\.onCard, true)
  }
}

/// The two answers beside each other, the main one first and wider; or one under the other where their words need it.
struct TrustAnswers: View {
  let acts: [Act]
  /// Whether the first stands out though the page has another that does.
  var isMain = false
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if type.isAccessibilitySize {
      VStack(spacing: 9) { all(true) }
    } else {
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 9) { all(false) }
        VStack(spacing: 9) { all(true) }
      }
    }
  }

  private func all(_ isStacked: Bool) -> some View {
    ForEach(Array(acts.enumerated()), id: \.element.id) { n, act in
      TrustAnswer(act: act, isMain: act.kind == .go || (isMain && n == 0), isWide: isStacked || n == 0)
    }
  }
}

private struct TrustAnswer: View {
  let act: Act
  let isMain: Bool
  let isWide: Bool
  @State private var asks = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Button { if act.sure != nil { asks = true } else { native.press(act) } } label: {
      Text(act.label)
        .font(.body.weight(.semibold))
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: act.label)
        .fixedSize(horizontal: !isWide, vertical: true)
        .foregroundStyle(isMain ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .frame(maxWidth: isWide ? CGFloat.infinity : nil, minHeight: 48)
        .background(isMain ? AnyShapeStyle(Glow.go) : AnyShapeStyle(Ink.fill), in: Capsule())
        .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .modifier(Asking(act: act, asks: $asks))
  }
}
