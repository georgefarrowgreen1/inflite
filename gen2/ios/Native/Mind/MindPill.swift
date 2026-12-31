import SwiftUI

/// What’s in the menu’s glass on an answer of Ask’s, or while it hears them.
struct MindPillView: View {
  let foot: MindFoot
  let isSmall: Bool
  @Environment(Native.self) private var native

  var body: some View {
    ZStack {
      switch foot {
      case .places: EmptyView()
      case .hears: MindListens().transition(.opacity)
      case .busy(let words, let press): MindDoing(words: words, press: press).transition(.opacity)
      case .next(let words, let press): button(words, "arrow.up") { native.press(press) }.accessibilityHint("Asks this for you").transition(.opacity)
      case .drop(let id):
        round("xmark", "Leave it as it was") { native.press(id) }.transition(.opacity)
      case .asks:
        if isSmall { round("keyboard", "Type to Ask") { MindTalk.shared.types = true }.transition(.opacity) } else { button("Ask something else", "keyboard") { MindTalk.shared.types = true }.transition(.opacity) }
      }
    }
    .foregroundStyle(Ink.main)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }

  private func round(_ symbol: String, _ label: String, _ does: @escaping () -> Void) -> some View {
    Button(action: does) {
      Image(systemName: symbol).font(.system(size: 20, weight: .semibold)).frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.88))
    .accessibilityLabel(label)
    .accessibilityShowsLargeContentViewer { Label(label, systemImage: symbol) }
  }

  private func button(_ words: String, _ symbol: String, _ does: @escaping () -> Void) -> some View {
    Button(action: does) {
      HStack(spacing: 10) {
        Text(words).font(.system(size: 17, weight: .semibold)).lineLimit(2).minimumScaleFactor(0.8).multilineTextAlignment(.leading)
        Spacer(minLength: 0)
        Image(systemName: symbol).font(.system(size: 16, weight: .semibold)).foregroundStyle(Ink.soft).accessibilityHidden(true)
      }
      .padding(.horizontal, 20)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.98))
    .accessibilityShowsLargeContentViewer { Label(words, systemImage: symbol) }
  }
}

/// What it’s doing. Pressed, it stops.
private struct MindDoing: View {
  let words: String
  let press: String?
  @Environment(Native.self) private var native

  var body: some View {
    pill.accessibilityShowsLargeContentViewer { if press == nil { Text(words) } else { Label(words, systemImage: "stop.fill") } }
  }

  @ViewBuilder private var pill: some View {
    if let press {
      Button { native.press(press) } label: { inside.contentShape(Rectangle()) }
        .buttonStyle(Pressing(small: 0.98))
        .accessibilityLabel(words)
        .accessibilityHint("Stops it")
    } else { inside.accessibilityElement(children: .combine) }
  }

  private var inside: some View {
    HStack(spacing: 10) {
      Text(words).font(.system(size: 17, weight: .semibold)).lineLimit(2).minimumScaleFactor(0.8).multilineTextAlignment(.leading).id(words).transition(.opacity)
      Spacer(minLength: 0)
      if press != nil { Image(systemName: "stop.fill").font(.system(size: 13, weight: .semibold)).frame(width: 30, height: 30).background(Ink.fill, in: Circle()).accessibilityHidden(true) }
    }
    .padding(.leading, 20)
    .padding(.trailing, 16)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .animation(.easeInOut(duration: 0.25), value: words)
  }
}

/// Their voice, and a way out of it for somebody who has nothing to let go of.
private struct MindListens: View {
  var body: some View {
    HStack(spacing: 0) {
      if MindTalk.shared.how == .tapped {
        Button { MindTalk.shared.stop() } label: { Image(systemName: "xmark").font(.system(size: 18, weight: .semibold)).frame(width: 54).frame(maxHeight: .infinity).contentShape(Rectangle()) }
          .buttonStyle(Pressing(small: 0.88))
          .accessibilityLabel("Stop listening")
      }
      MindWave().padding(.horizontal, 16)
    }
  }
}

/// The one gold button, which keeps it. Nothing’s changed or sent until this is pressed.
struct MindKeeps: View {
  let keep: MindPill.Keep
  @Environment(Native.self) private var native
  @State private var pressed = 0

  var body: some View {
    Button {
      pressed += 1
      native.press(keep.id)
    } label: {
      Text(keep.label)
        .font(.system(size: 18, weight: .semibold))
        .lineLimit(2)
        .minimumScaleFactor(0.75)
        .multilineTextAlignment(.center)
        .foregroundStyle(Glow.onAccent)
        .contentTransition(.opacity)
        .padding(.horizontal, 14)
        .frame(maxWidth: .infinity)
        .frame(height: Room.menu)
        .background(Glow.go, in: Capsule())
        .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .sensoryFeedback(.impact(weight: .medium), trigger: pressed)
    .accessibilitySortPriority(3)
    .accessibilityShowsLargeContentViewer { Label(keep.label, systemImage: "checkmark") }
  }
}

/// Amber round the orb while it listens or looks.
struct MindHalo: View {
  let isOn: Bool
  @State private var isWide = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Circle()
      .fill(RadialGradient(colors: [MindInks.sun.opacity(0.75), MindInks.sun.opacity(0)], center: .center, startRadius: Room.menu * 0.36, endRadius: Room.menu * 0.82))
      .frame(width: Room.menu * 1.64, height: Room.menu * 1.64)
      .scaleEffect(isWide && !still ? 1.12 : 0.96)
      .opacity(isOn ? 1 : 0)
      .animation(.easeInOut(duration: 0.3), value: isOn)
      .onChange(of: isOn, initial: true) { _, now in
        guard now, !still else { return isWide = false }
        withAnimation(.easeInOut(duration: 1.3).repeatForever(autoreverses: true)) { isWide = true }
      }
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// What’s felt as they talk: that it’s listening, that letting go would forget it, and that it’s asked.
struct MindFelt: ViewModifier {
  func body(content: Content) -> some View {
    let talk = MindTalk.shared
    content
      .sensoryFeedback(trigger: talk.how) { was, now in was == .none && now != .none ? .impact(weight: .medium) : nil }
      .sensoryFeedback(trigger: talk.isAway) { _, now in talk.how == .held ? .impact(flexibility: now ? .rigid : .soft, intensity: 0.7) : nil }
      .sensoryFeedback(.impact(weight: .light), trigger: talk.asked)
  }
}
