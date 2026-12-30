import SwiftUI

/// Astra’s inner pages: night, whatever the phone is, with a light of its own from the top. What’s at the foot stays at hand, and the clock and the corner
/// are white however far down it is.
struct StudioDark<Inside: View, Foot: View>: View {
  /// From the top, down to the night.
  private let light: [Color]
  private let foot: Foot
  private let inside: Inside
  @State private var offset: Double = 0
  @State private var turned: Double = 0
  @State private var position = ScrollPosition(edge: .top)
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(light: [Color], @ViewBuilder foot: () -> Foot, @ViewBuilder inside: () -> Inside) {
    self.light = light
    self.foot = foot()
    self.inside = inside()
  }

  var body: some View {
    ScrollView {
      VStack(spacing: Room.between) { inside }
        .padding(.horizontal, Room.side)
        .padding(.bottom, 12)
        .frame(maxWidth: Room.widest)
        .frame(maxWidth: .infinity)
    }
    .scrollIndicators(.hidden)
    .scrollPosition($position)
    .onScrollGeometryChange(for: Double.self) { scroll in
      let end = max(0, scroll.contentSize.height + scroll.contentInsets.top + scroll.contentInsets.bottom - scroll.containerSize.height)
      return (min(end, max(0, Double(scroll.contentOffset.y + scroll.contentInsets.top))) / 12).rounded() * 12
    } action: { _, now in
      offset = now
      tell()
      if shows { turned = stage.reads(to: now, since: turned) }
    }
    .safeAreaInset(edge: .bottom, spacing: 0) { foot }
    .background { ground.ignoresSafeArea() }
    .overlay(alignment: .top) { top }
    .environment(\.colorScheme, .dark)
    .onChange(of: shows, initial: true) { _, _ in tell() }
    .onChange(of: stage.toTop) { _, _ in
      if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .top) } }
    }
  }

  private var ground: some View { LinearGradient(colors: light + [StudioInk.night, StudioInk.night], startPoint: .top, endPoint: .bottom) }

  /// What goes up under the clock and the corner’s buttons fades away, once something has.
  private var top: some View {
    let over = light.first ?? StudioInk.night
    return LinearGradient(colors: [over, over.opacity(0)], startPoint: .top, endPoint: .bottom)
      .frame(height: 24)
      .background(alignment: .bottom) { over.frame(height: 200).offset(y: -24) }
      .opacity(offset > 4 ? 1 : 0)
      .animation(.easeOut(duration: 0.2), value: offset > 4)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }

  private func tell() {
    guard shows else { return }
    stage.isAtTop = offset < 6
    if !stage.hero { stage.hero = true }
    if stage.veil != 0 { stage.veil = 0 }
    if stage.sheetUp { stage.sheetUp = false }
  }
}

enum StudioInk {
  static let night = Glow.hex(0x0b0d14)
  /// The light over the hills, and in the hills themselves.
  static let dusk = Glow.hex(0x2a1408), ridge = Glow.hex(0xc55f17), earth = Glow.hex(0x7a3d10)

  static func of(_ pace: MeetsBit.Pace) -> Color {
    switch pace {
    case .easy: return Glow.hex(0x4c9df0)
    case .steady: return Glow.hex(0x34b37a)
    case .hard: return Glow.hex(0xf0842c)
    }
  }
}

/// What there is to do, with the one that stands out as wide as there’s room for, and any others that are only a glyph round beside it.
struct StudioActs: View {
  let acts: [Act]

  private var round: [Act] { acts.contains { $0.kind == .go } ? acts.filter { $0.kind != .go && $0.glyph != nil } : [] }

  var body: some View {
    let round = round, wide = acts.filter { act in !round.contains { $0.id == act.id } }
    HStack(spacing: 10) {
      ForEach(wide) { act in StudioAct(act: act, isRound: false) }
      ForEach(round) { act in StudioAct(act: act, isRound: true) }
    }
  }
}

struct StudioAct: View {
  let act: Act
  let isRound: Bool
  @State private var asks = false
  @Environment(Native.self) private var native

  var body: some View {
    let isGo = act.kind == .go
    Button { if act.sure != nil { asks = true } else { native.press(act) } } label: {
      StudioActFace(label: act.label, glyph: act.glyph, isGo: isGo, isRound: isRound)
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .accessibilityLabel(act.label)
    .modifier(Asking(act: act, asks: $asks))
  }
}

struct StudioActFace: View {
  let label: String
  let glyph: String?
  let isGo: Bool
  let isRound: Bool

  var body: some View {
    if isRound {
      Glyph(glyph ?? "more", size: 22)
        .foregroundStyle(Color.white)
        .frame(width: 58, height: 58)
        .background(Color.white.opacity(0.14), in: Circle())
        .contentShape(Circle())
    } else {
      HStack(spacing: 8) {
        if let glyph { Glyph(glyph, size: 20) }
        Text(label).font(.title3.weight(.semibold)).multilineTextAlignment(.center)
      }
      .foregroundStyle(isGo ? Glow.onAccent : Color.white)
      .padding(.horizontal, 16)
      .padding(.vertical, 10)
      .frame(maxWidth: .infinity, minHeight: 58)
      .background { back }
      .contentShape(RoundedRectangle(cornerRadius: 29, style: .continuous))
    }
  }

  @ViewBuilder private var back: some View {
    let shape = RoundedRectangle(cornerRadius: 29, style: .continuous)
    if isGo { shape.fill(Glow.go) } else { shape.fill(Color.white.opacity(0.14)) }
  }
}

/// At the foot of the page, over what goes by under it.
struct StudioFoot<Inside: View>: View {
  private let inside: Inside
  init(@ViewBuilder _ inside: () -> Inside) { self.inside = inside() }

  var body: some View {
    inside
      .padding(.horizontal, Room.side)
      .padding(.top, 14)
      .padding(.bottom, 10)
      .frame(maxWidth: Room.widest)
      .frame(maxWidth: .infinity)
      .background {
        LinearGradient(stops: [.init(color: StudioInk.night.opacity(0), location: 0), .init(color: StudioInk.night.opacity(0.94), location: 0.36), .init(color: StudioInk.night, location: 1)], startPoint: .top, endPoint: .bottom)
          .padding(.top, -14)
          .ignoresSafeArea(edges: .bottom)
          .allowsHitTesting(false)
      }
  }
}
