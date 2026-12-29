import SwiftUI

/// The way in: the lake as it is at this hour, a hello typed out over it, and one thing to press. It’s over everything else for as
/// long as the web page says so, and whatever comes after it is the web page’s own, over the same lake.
struct SignInPage: View {
  let paper: Paper
  let press: (Act) -> Void
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  private var buttons: [Act] { paper.parts.flatMap { part -> [Act] in if case .acts(let its) = part.what { return its.acts } else { return [] } } }
  private var notes: [String] { paper.parts.compactMap { part in if case .say(let its) = part.what { return its.text } else { return nil } } }
  private var isBusy: Bool { paper.waiting == true }

  var body: some View {
    GeometryReader { room in
      ScrollView {
        VStack(alignment: .leading, spacing: 0) {
          Text("InFlite").font(.system(.title3, design: .rounded, weight: .semibold)).foregroundStyle(.white.opacity(0.92))
          Spacer(minLength: type.isAccessibilitySize ? 24 : 150)
          words
          // (nothing’s known yet: only the lake and the hello)
          if !buttons.isEmpty { acts.transition(still ? .opacity : .opacity.combined(with: .offset(y: 26))) }
        }
        .frame(maxWidth: 460, minHeight: room.size.height - 26, alignment: .leading)
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 24)
        .padding(.top, 10)
        .padding(.bottom, 16)
      }
      .scrollBounceBehavior(.basedOnSize)
      .scrollIndicators(.hidden)
    }
    .background { SignInSky(scene: paper.scene) }
    .environment(\.colorScheme, .dark)
    .environment(\.paperLook, .full)
    .foregroundStyle(.white)
    .animation(still ? .easeInOut(duration: 0.15) : .spring(response: 0.55, dampingFraction: 0.86), value: buttons.isEmpty)
    .animation(.easeInOut(duration: 0.2), value: notes)
    .onAppear { StatusWords.shared.use(white: true, by: "way in") }
    .onDisappear { StatusWords.shared.use(white: false, by: "way in") }
    .accessibilityIdentifier("sign-in")
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 12) {
      TypedHello(lines: paper.hello ?? [])
      Text(paper.title).font(.title3.weight(.semibold)).accessibilityAddTraits(.isHeader)
      if let says = paper.says { Text(says).font(.body).foregroundStyle(.white.opacity(0.88)) }
      ForEach(notes, id: \.self) { note in
        Text(note)
          .font(.callout.weight(.medium))
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(14)
          .glass(18)
          .transition(.opacity)
      }
    }
    .shadow(color: Color(red: 0.03, green: 0.04, blue: 0.1).opacity(0.45), radius: 9, y: 1)
    .fixedSize(horizontal: false, vertical: true)
    .onChange(of: notes) { _, now in if let said = now.first { AccessibilityNotification.Announcement(said).post() } }
  }

  private var acts: some View {
    VStack(spacing: 11) {
      GlassTogether(spacing: 8) {
        VStack(spacing: 11) {
          ForEach(buttons) { act in SignInButton(act: act, isWorking: isBusy && act.kind == .go) { press(act) } }
        }
      }
      let links = paper.acts ?? []
      if !links.isEmpty {
        ViewThatFits(in: .horizontal) {
          HStack(spacing: 4) { ForEach(links) { link($0) } }
          VStack(spacing: 0) { ForEach(links) { link($0) } }
        }
        .frame(maxWidth: .infinity)
      }
    }
    .padding(.top, 24)
  }

  private func link(_ act: Act) -> some View {
    Button { press(act) } label: {
      Text(act.label).font(.subheadline.weight(.medium)).foregroundStyle(.white.opacity(0.94)).padding(.horizontal, 12).frame(minHeight: 44).contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
  }
}

/// The one that stands out is the colour of the sun going down. The rest are glass.
private struct SignInButton: View {
  let act: Act
  let isWorking: Bool
  let press: () -> Void

  private var isMain: Bool { act.kind == .go }

  var body: some View {
    Button {
      UIImpactFeedbackGenerator(style: isMain ? .medium : .light).impactOccurred()
      press()
    } label: {
      if isMain { inside.background(Glow.accent, in: Capsule()).contentShape(Capsule()) } else { inside.glass(28, live: true) }
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
  }

  private var inside: some View {
    HStack(spacing: 10) {
      if isWorking {
        ProgressView().tint(Glow.onAccent)
      } else if let glyph = act.glyph {
        Image(systemName: Glyph.symbol(glyph)).font(.body.weight(.semibold)).accessibilityHidden(true)
      }
      Text(act.label).font(.body.weight(.semibold)).multilineTextAlignment(.center)
    }
    .foregroundStyle(isMain ? Glow.onAccent : Color.white)
    .padding(.horizontal, 18)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, minHeight: 56)
  }
}

/// The lake, a little darker towards the foot, where the words are.
private struct SignInSky: View {
  let scene: Scene?

  var body: some View {
    ZStack {
      Backdrop(scene: scene, look: .full, rests: false)
      LinearGradient(
        stops: [
          .init(color: .clear, location: 0.3), .init(color: Color(red: 0.05, green: 0.05, blue: 0.13).opacity(0.42), location: 0.62),
          .init(color: Color(red: 0.05, green: 0.05, blue: 0.13).opacity(0.72), location: 1),
        ], startPoint: .top, endPoint: .bottom)
    }
    .ignoresSafeArea()
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// Each of them typed out, left a while and taken away again. With less motion there’s only the first. The room is always the longest’s.
private struct TypedHello: View {
  let lines: [String]
  @ScaledMetric(relativeTo: .title3) private var size: CGFloat = 42
  @State private var shown = ""
  @State private var isWaiting = false
  @Environment(\.accessibilityReduceMotion) private var still

  private var longest: String { lines.max { $0.count < $1.count } ?? " " }

  var body: some View {
    Text(longest)
      .hidden()
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay(alignment: .bottomLeading) { (Text(shown) + Text(still ? "" : "|").foregroundColor(isWaiting ? Glow.accent.opacity(0.55) : Glow.accent).fontWeight(.light)).frame(maxWidth: .infinity, alignment: .leading) }
      .font(.system(size: min(size, 60), weight: .bold))
      .tracking(-1)
      .minimumScaleFactor(0.6)
      .accessibilityHidden(true)
      .task(id: Typing(lines: lines, still: still)) { await type() }
  }

  private struct Typing: Equatable {
    let lines: [String]
    let still: Bool
  }

  private func type() async {
    guard let first = lines.first else { return shown = "" }
    guard !still else { return shown = first }
    func rest(_ ms: UInt64) async -> Bool {
      try? await Task.sleep(nanoseconds: ms * 1_000_000)
      return !Task.isCancelled
    }
    shown = ""
    guard await rest(450) else { return }
    while true {
      for line in lines {
        var so = ""
        for letter in line {
          so.append(letter)
          shown = so
          guard await rest(UInt64.random(in: 55...115) + (".,?".contains(letter) ? 170 : 0)) else { return }
        }
        isWaiting = true
        guard await rest(3200) else { return }
        isWaiting = false
        while !shown.isEmpty {
          shown.removeLast()
          guard await rest(26) else { return }
        }
        guard await rest(420) else { return }
      }
    }
  }
}
