import SwiftUI

/// Their week as a skyline: each day’s session standing as the shape it is. A finger along it, or a day pressed, and the card under it is that
/// day’s at once. One that’s to come can be held and carried to another day.
struct PlanSkyline: View {
  private let part: SkylineBit
  private let id: String
  private let before: Act?
  private let after: Act?
  @State private var chosen: String?
  @State private var wide: CGFloat = 358
  @State private var grown = false
  /// The card, pulled aside: far enough, and it’s another week.
  @State private var pulled: CGFloat = 0
  @State private var lifted: Lifted?
  /// Somebody’s finger chose it, so it’s felt.
  @State private var isTheirs = false
  @State private var spot = SunSpot()
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  /// The one that’s being carried: whose, from which day, and how far its finger has gone.
  private struct Lifted: Equatable {
    var card: String
    var from: Int
    var start: CGFloat
    var far: CGFloat = 0
    var over: Int?
  }

  init(part: SkylineBit, id: String, before: Act? = nil, after: Act? = nil) {
    self.part = part
    self.id = id
    self.before = before
    self.after = after
  }

  private static let tall: CGFloat = 176
  private var at: Int { PlanSums.open(chosen, part) }

  var body: some View {
    VStack(spacing: Room.between + 4) {
      if !part.days.isEmpty { skyline }
      if part.days.indices.contains(at) {
        PlanDayCard(day: part.days[at])
          .contentShape(Rectangle())
          .gesture(SidePull(right: before != nil, left: after != nil, moved: { pulled = $0 }, ended: { turn($0) }))
      }
    }
    .offset(x: still ? 0 : pulled)
    .sensoryFeedback(.selection, trigger: at) { _, _ in isTheirs }
    .sensoryFeedback(.impact(weight: .medium), trigger: lifted?.card) { _, now in now != nil }
    .sensoryFeedback(.selection, trigger: lifted?.over) { _, _ in lifted != nil }
    .sensoryFeedback(.impact(weight: .light), trigger: PlanSums.turns(Double(pulled)) != 0) { _, now in now }
    .onChange(of: part.from) { was, now in comes(from: now > was ? 1 : -1) }
    .onChange(of: shows) { _, _ in
      if pulled != 0 { pulled = 0 }
      lifted = nil
    }
  }

  // MARK: - The days

  private var skyline: some View {
    HStack(spacing: 0) {
      ForEach(Array(part.days.enumerated()), id: \.element.id) { n, day in
        PlanColumn(day: day, isOn: n == (lifted?.over ?? at), grown: grown || still, wait: still ? 0 : Double(n) * 0.045, isUp: lifted?.from == n, far: lifted?.from == n ? lifted?.far ?? 0 : 0)
          .zIndex(lifted?.from == n ? 1 : 0)
      }
    }
    .frame(height: Self.tall)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
    .onGeometryChange(for: CGPoint.self) { $0.frame(in: .global).origin } action: { spot.origin = $0 }
    .contentShape(Rectangle())
    .modifier(Slid { x in if let x, lifted == nil { choose(PlanSums.under(Double(x), wide: Double(wide), count: part.days.count)) } })
    .gesture(DayHold(began: { hold($0 - spot.origin.x) }, moved: { carry($0 - spot.origin.x) }, ended: { drop($0) }))
    .onTapGesture { place in choose(PlanSums.under(Double(place.x), wide: Double(wide), count: part.days.count)) }
    .padding(.horizontal, -4)
    .firstSeen { grown = true }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue(part.days.indices.contains(at) ? part.days[at].says : "")
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: choose(min(part.days.count - 1, at + 1))
      case .decrement: choose(max(0, at - 1))
      @unknown default: break
      }
    }
  }

  private func choose(_ n: Int?) {
    guard let n, part.days.indices.contains(n), n != at else { return }
    isTheirs = true
    withAnimation(still ? nil : Animation.small) { chosen = part.days[n].day }
  }

  // MARK: - Carrying one

  private func hold(_ x: CGFloat) {
    guard let n = PlanSums.under(Double(x), wide: Double(wide), count: part.days.count), let card = part.days[n].cards.first(where: { $0.carry == true }) else { return }
    choose(n)
    withAnimation(still ? nil : Animation.small) { lifted = Lifted(card: card.id, from: n, start: x) }
  }
  private func carry(_ x: CGFloat) {
    guard var now = lifted else { return }
    now.far = x - now.start
    now.over = PlanSums.lands(part.days, from: now.from, over: PlanSums.under(Double(x), wide: Double(wide), count: part.days.count))
    lifted = now
  }
  private func drop(_ isDone: Bool) {
    guard let was = lifted else { return }
    withAnimation(still ? nil : Animation.page) {
      lifted = nil
      if isDone, let over = was.over { chosen = part.days[over].day }
    }
    // (the web page moves it, or asks first where that day has something on it, and what it says of the week next has it there)
    if isDone, let over = was.over { native.press("carry", value: "\(was.card) \(part.days[over].day)") }
  }

  // MARK: - Another week

  private func turn(_ far: CGFloat) {
    let way = PlanSums.turns(Double(far))
    if let act = way < 0 ? before : way > 0 ? after : nil {
      isTheirs = false
      native.press(act)
    }
    withAnimation(still ? nil : Animation.page) { pulled = 0 }
  }
  /// The week that’s come does so from the side it’s on.
  private func comes(from side: CGFloat) {
    chosen = nil
    isTheirs = false
    guard !still, shows else { return }
    pulled = side * 120
    withAnimation(Animation.page) { pulled = 0 }
  }
}

/// A day: its session’s shape, or a low bar for a rest, over its letter.
private struct PlanColumn: View {
  let day: SkylineBit.Day
  let isOn: Bool
  let grown: Bool
  let wait: Double
  /// It’s been lifted, and goes with the finger.
  let isUp: Bool
  let far: CGFloat
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.colorScheme) private var scheme

  private var pieces: [PlanPiece] { day.cards.flatMap(\.bits) }
  /// Those to come are paler, and so is one that wasn’t done.
  private var strength: Double { day.ticked == true || day.today == true || isUp ? 1 : isOn ? 0.8 : 0.45 }

  var body: some View {
    VStack(spacing: 9) {
      ZStack(alignment: .bottom) {
        if pieces.isEmpty {
          Capsule().fill(Ink.fill).frame(height: 4)
        } else {
          PlanShape(pieces: pieces)
            .opacity(strength)
            .scaleEffect(x: 1, y: grown ? 1 : 0.03, anchor: .bottom)
            .animation(still ? nil : .spring(response: 0.5, dampingFraction: 0.72).delay(wait), value: grown)
            .scaleEffect(isUp && !still ? 1.08 : 1, anchor: .bottom)
            .offset(x: far, y: isUp ? -6 : 0)
        }
        if day.race != nil { Glyph("flag", size: 17).foregroundStyle(Glow.words).frame(maxHeight: .infinity, alignment: .top) }
      }
      .frame(height: 112)
      foot.frame(height: 24)
    }
    .padding(.horizontal, 5)
    .padding(.top, 14)
    .padding(.bottom, 8)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
    .background {
      if isOn {
        RoundedRectangle(cornerRadius: 20, style: .continuous)
          .fill(Room.paper)
          .shadow(color: Color.black.opacity(scheme == .dark ? 0 : 0.08), radius: 10, y: 4)
      }
    }
  }

  @ViewBuilder private var foot: some View {
    if day.ticked == true {
      Image(systemName: "checkmark")
        .font(.system(size: 11, weight: .heavy))
        .foregroundStyle(Glow.onAccent)
        .frame(width: 22, height: 22)
        .background(Glow.gold, in: Circle())
    } else {
      Text(day.short)
        .font(.system(size: 15, weight: day.today == true ? .heavy : .semibold))
        .foregroundStyle(day.today == true ? AnyShapeStyle(Glow.words) : isOn ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Ink.soft))
    }
  }
}

/// Held for a moment, and then wherever the finger goes. Until it’s been held the page scrolls and the days are slid as ever.
private struct DayHold: UIGestureRecognizerRepresentable {
  let began: (CGFloat) -> Void
  let moved: (CGFloat) -> Void
  /// Whether it was let go, and not taken away.
  let ended: (Bool) -> Void

  final class Coordinator {}
  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UILongPressGestureRecognizer {
    let hold = UILongPressGestureRecognizer()
    hold.minimumPressDuration = 0.38
    hold.allowableMovement = 8
    return hold
  }

  func updateUIGestureRecognizer(_ recognizer: UILongPressGestureRecognizer, context: Context) {}

  func handleUIGestureRecognizerAction(_ recognizer: UILongPressGestureRecognizer, context: Context) {
    let x = recognizer.location(in: nil).x
    switch recognizer.state {
    case .began: began(x)
    case .changed: moved(x)
    case .ended: ended(true)
    case .cancelled, .failed: ended(false)
    default: break
    }
  }
}
