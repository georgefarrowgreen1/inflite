import SwiftUI

/// The way in: the lake as it is at this hour, a hello typed out over it, and one thing to press at the foot. Nothing else moves. It’s over everything else for as
/// long as the web page says so, and whatever comes after it is over the same lake (WayInPage.swift).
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
          name
          TypedHello(lines: paper.hello ?? []).padding(.top, 26)
          Spacer(minLength: type.isAccessibilitySize ? 24 : 120)
          words
          // (nothing’s known yet: only the lake and the hello)
          if !buttons.isEmpty { acts.transition(.opacity) }
        }
        .frame(maxWidth: 460, minHeight: room.size.height - 26, alignment: .leading)
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 24)
        .padding(.top, 14)
        .padding(.bottom, 12)
      }
      .scrollBounceBehavior(.basedOnSize)
      .scrollIndicators(.hidden)
    }
    .background { SignInSky(scene: paper.scene) }
    .environment(\.colorScheme, .dark)
    .environment(\.paperLook, .full)
    .foregroundStyle(.white)
    .animation(.easeInOut(duration: still ? 0.15 : 0.4), value: buttons.isEmpty)
    .animation(.easeInOut(duration: 0.2), value: notes)
    .onAppear { StatusWords.shared.use(white: true, by: "way in") }
    .onDisappear { StatusWords.shared.use(white: false, by: "way in") }
    .accessibilityIdentifier("sign-in")
  }

  private var name: some View {
    HStack(spacing: 9) {
      PetalMark().frame(width: 24, height: 24)
      Text("InFlite").font(.title3.weight(.bold)).tracking(-0.3)
    }
    .foregroundStyle(.white)
    .shadow(color: Color(red: 0.03, green: 0.04, blue: 0.1).opacity(0.45), radius: 9, y: 1)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("InFlite")
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 8) {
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

  /// One that stands out, and everything else in plain words under it.
  private var acts: some View {
    VStack(spacing: 2) {
      ForEach(buttons.filter { $0.kind == .go }) { act in SignInButton(act: act, isWorking: isBusy) { press(act) }.padding(.bottom, 6) }
      ForEach(buttons.filter { $0.kind != .go }) { act in SignInButton(act: act, isWorking: false) { press(act) } }
      let links = paper.acts ?? []
      if !links.isEmpty {
        ViewThatFits(in: .horizontal) {
          HStack(spacing: 4) { ForEach(links) { link($0) } }
          VStack(spacing: 0) { ForEach(links) { link($0) } }
        }
        .frame(maxWidth: .infinity)
      }
    }
    .padding(.top, 20)
  }

  private func link(_ act: Act) -> some View {
    Button { press(act) } label: {
      Text(act.label).font(.subheadline.weight(.medium)).foregroundStyle(.white.opacity(0.86)).padding(.horizontal, 12).frame(minHeight: 44).contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
  }
}

/// The one that stands out is the colour of the sun going down.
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
      if isMain { inside.background(Glow.go, in: Capsule()).contentShape(Capsule()) } else { inside.shadow(color: Color(red: 0.03, green: 0.04, blue: 0.1).opacity(0.45), radius: 9, y: 1).contentShape(Rectangle()) }
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
  }

  private var inside: some View {
    HStack(spacing: 10) {
      if isWorking {
        ProgressView().tint(Glow.onAccent)
      } else if isMain, let glyph = act.glyph {
        Image(systemName: Glyph.symbol(glyph)).font(.body.weight(.semibold)).accessibilityHidden(true)
      }
      Text(act.label).font(.body.weight(.semibold)).multilineTextAlignment(.center)
    }
    .foregroundStyle(isMain ? Glow.onAccent : Color.white)
    .padding(.horizontal, 18)
    .padding(.vertical, isMain ? 12 : 8)
    .frame(maxWidth: .infinity, minHeight: isMain ? 56 : 46)
  }
}

/// The lake, a little darker at the top and towards the foot, where the words are.
struct SignInSky: View {
  let scene: Scene?
  /// There are words all the way down it.
  var isDeep = false
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    ZStack {
      Backdrop(scene: scene, look: .full, rests: false)
      LinearGradient(
        stops: [
          .init(color: Color(red: 0.05, green: 0.05, blue: 0.13).opacity(0.36), location: 0), .init(color: .clear, location: 0.42), .init(color: Color(red: 0.05, green: 0.05, blue: 0.13).opacity(0.42), location: 0.62),
          .init(color: Color(red: 0.05, green: 0.05, blue: 0.13).opacity(0.72), location: 1),
        ], startPoint: .top, endPoint: .bottom)
      if isDeep { LateInk.shade.opacity(contrast == .increased ? 0.72 : 0.42) }
    }
    .ignoresSafeArea()
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// Each of them typed out, left a while and taken away again. With less motion there’s only the first. The room is always the longest’s.
private struct TypedHello: View {
  let lines: [String]
  @ScaledMetric(relativeTo: .title3) private var size: CGFloat = 44
  @State private var shown = ""
  @State private var isWaiting = false
  @Environment(\.accessibilityReduceMotion) private var still

  private var longest: String { lines.max { $0.count < $1.count } ?? " " }

  var body: some View {
    Text(longest)
      .hidden()
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay(alignment: .topLeading) { (Text(shown) + Text(still ? "" : "|").foregroundColor(isWaiting ? Glow.accent.opacity(0.55) : Glow.accent).fontWeight(.light)).frame(maxWidth: .infinity, alignment: .leading) }
      .font(.system(size: min(size, 60), weight: .bold))
      .tracking(-1)
      .minimumScaleFactor(0.6)
      .shadow(color: Color(red: 0.03, green: 0.04, blue: 0.1).opacity(0.45), radius: 9, y: 1)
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
