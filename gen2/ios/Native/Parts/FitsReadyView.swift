import SwiftUI

/// Ready: a score as an arc that comes apart into what it’s made of, and fourteen nights under it.
struct FitsReadyView: View {
  let page: FitsPiece<FitsReady>
  /// What it’s made of is what’s shown.
  @State private var isApart = FitsHand.isHeldForItsPicture
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ page: FitsPiece<FitsReady>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      let made = got.score == nil ? nil : got.made, shows = isApart && made != nil
      if let score = got.score {
        FitsScore(score: score, made: made, isApart: shows) { withAnimation(still ? .easeInOut(duration: 0.15) : .spring(response: 0.4, dampingFraction: 0.86)) { isApart.toggle() } }
          .padding(.top, -2)
          .padding(.bottom, -16)
          .fitsDraws(.ready)
      }
      if shows, let made {
        VStack(alignment: .leading, spacing: 10) {
          FitsSay(title: made.title)
          VStack(spacing: 0) {
            ForEach(Array(made.items.enumerated()), id: \.element.id) { n, item in
              if n > 0 { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, FitsRoom.side + 18).padding(.trailing, FitsRoom.side).accessibilityHidden(true) }
              FitsMadeRow(item: item)
            }
          }
        }
        .transition(.opacity)
      } else {
        FitsSay(title: got.title, text: got.text)
      }
      FitsUnder(page.now)
      if let nights = got.nights, !nights.isEmpty {
        VStack(spacing: 0) {
          Rectangle().fill(Ink.line).frame(height: 0.5).padding(.horizontal, FitsRoom.side).padding(.bottom, 11).accessibilityHidden(true)
          ForEach(nights) { one in FitsNightsRow(nights: one) }
        }
      }
    }
  }
}

// MARK: - The score

/// The arc, as far round as the score is. Pressed, or held for a moment, it comes apart in its own place, and stays so until it’s pressed again: nobody can read under a thumb.
private struct FitsScore: View {
  let score: FitsReady.Score
  let made: FitsReady.Made?
  let isApart: Bool
  let turns: () -> Void
  /// (for as long as a finger’s on it, the glass gives and shines)
  @State private var isDown = false
  /// It’s come apart under a finger that’s still there, which mustn’t put it back as it’s lifted.
  @State private var isHeld = false
  @State private var waits: Task<Void, Never>?
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.verticalSizeClass) private var high

  var body: some View {
    let tall = FitsSums.tall(240, room: hand?.tall ?? 700, isLow: high == .compact)
    GeometryReader { room in
      let scale = min(1, Double(room.size.width + Room.side * 2) / 390, tall / 240)
      face(scale: scale, wide: Double(room.size.width))
    }
    .frame(height: CGFloat(tall))
    .sensoryFeedback(.selection, trigger: isApart)
    .onDisappear { waits?.cancel() }
  }

  @ViewBuilder private func face(scale: Double, wide: Double) -> some View {
    let items = made?.items ?? [], centre = FitsSums.Spot(wide / 2, 158 * scale)
    ZStack {
      // (with Reduce Motion one fades to the other)
      if still { ZStack { arc(items, centre, scale).id(isApart).transition(.opacity) } } else { arc(items, centre, scale) }
      Text(score.value)
        .font(.system(size: 98 * CGFloat(scale), weight: .semibold))
        .tracking(-6 * CGFloat(scale))
        .monospacedDigit()
        .foregroundStyle(Ink.main)
        .lineLimit(1)
        .minimumScaleFactor(0.4)
        .contentTransition(still ? .identity : .numericText())
        .frame(width: 194 * CGFloat(scale))
        // (what’s set close is set close after the last one as well)
        .offset(x: -3 * CGFloat(scale))
        .position(x: centre.x, y: 153 * scale)
        .allowsHitTesting(false)
    }
    .contentShape(Rectangle())
    .modifier(Pressed(isOn: made != nil, isDown: { downs($0) }, does: { if !isHeld { turns() } }))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(score.says)
    .modifier(Spoken(made: made, isApart: isApart, does: turns))
  }

  /// It’s one piece of glass, on the end of what’s lit, and goes with it as it comes apart.
  private func arc(_ items: [FitsReady.Made.Item], _ centre: FitsSums.Spot, _ scale: Double) -> some View {
    let all = items.map { (got: $0.got, of: $0.of) }, apart: Double = isApart ? 1 : 0, drawn: Double = isDrawn ? 1 : 0
    return ZStack {
      FitsScoreArc(at: score.at, items: all, inks: items.map { FitsScale.of($0.id) }, apart: apart, drawn: drawn, centre: centre, scale: scale)
      if made != nil { FitsScoreEnd(at: score.at, items: all, apart: apart, drawn: drawn, centre: centre, round: 122 * scale, isHeld: isDown || FitsHand.isHeldForItsPicture) }
    }
  }

  /// Held for a moment, it comes apart without being let go. A finger that moves on is the page’s, or a swipe, and by then it isn’t down any more.
  private func downs(_ now: Bool) {
    isDown = now
    waits?.cancel()
    guard now else { return }
    isHeld = false
    waits = Task { @MainActor in
      try? await Task.sleep(nanoseconds: 380_000_000)
      guard !Task.isCancelled else { return }
      isHeld = true
      turns()
    }
  }

  /// A button, where there’s anything it’s made of.
  private struct Pressed: ViewModifier {
    let isOn: Bool
    let isDown: (Bool) -> Void
    let does: () -> Void

    func body(content: Content) -> some View {
      if isOn { Button(action: does) { content }.buttonStyle(Told(says: isDown)) } else { content }
    }
    private struct Told: ButtonStyle {
      let says: (Bool) -> Void
      func makeBody(configuration: Configuration) -> some View { configuration.label.onChange(of: configuration.isPressed) { _, now in says(now) } }
    }
  }
  private struct Spoken: ViewModifier {
    let made: FitsReady.Made?
    let isApart: Bool
    let does: () -> Void

    func body(content: Content) -> some View {
      if let made {
        content
          .accessibilityAddTraits(.isButton)
          .accessibilityHint(isApart ? "" : made.title)
          .accessibilityValue(isApart ? "Open" : "")
          .accessibilityAction { does() }
      } else { content }
    }
  }
}

private struct FitsScoreArc: View, Animatable {
  let at: Double
  let items: [(got: Double, of: Double)]
  let inks: [Double]
  var apart: Double
  var drawn: Double
  let centre: FitsSums.Spot
  let scale: Double
  @Environment(\.colorScheme) private var scheme

  var animatableData: AnimatablePair<Double, Double> {
    get { AnimatablePair(apart, drawn) }
    set {
      apart = newValue.first
      drawn = newValue.second
    }
  }

  var body: some View {
    let scheme = scheme, inks = inks, apart = RoomsSums.within(apart), centre = centre, scale = scale, parts = FitsSums.arc(at * drawn, items, apart: apart)
    Canvas { context, _ in FitsArc.draw(&context, parts, centre: centre, round: 122 * scale, thick: 30 * CGFloat(scale), scheme: scheme, inks: inks, apart: apart) }
      .accessibilityHidden(true)
  }
}

/// The glass that’s taken hold of: where what’s lit ends.
private struct FitsScoreEnd: View, Animatable {
  let at: Double
  let items: [(got: Double, of: Double)]
  var apart: Double
  var drawn: Double
  let centre: FitsSums.Spot
  let round: Double
  let isHeld: Bool

  var animatableData: AnimatablePair<Double, Double> {
    get { AnimatablePair(apart, drawn) }
    set {
      apart = newValue.first
      drawn = newValue.second
    }
  }

  var body: some View {
    let end = FitsSums.arc(at * drawn, items, apart: RoomsSums.within(apart)).last?.litTo ?? -FitsSums.turn, spot = FitsSums.on(end, centre: centre, round: round)
    Color.clear.frame(width: 50, height: 50).lens(25, held: isHeld).position(x: spot.x, y: spot.y).accessibilityHidden(true)
  }
}

/// One of the three: how much of it there was, of the most there could be, and why.
private struct FitsMadeRow: View {
  let item: FitsReady.Made.Item
  @Environment(\.colorScheme) private var scheme
  @Environment(\.dynamicTypeSize) private var type

  /// “26 of 44”: the 26 is what’s read, and the rest is beside it.
  private var value: Text {
    let first = item.value.prefix { $0 != " " }
    return Text(first).font(.title2.weight(.bold)).foregroundStyle(Ink.main) + Text(item.value.dropFirst(first.count)).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft)
  }

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 12))
    across {
      HStack(alignment: .firstTextBaseline, spacing: 9) {
        Circle().fill(FitsInk.of(FitsScale.of(item.id), scheme)).frame(width: 9, height: 9).alignmentGuide(.firstTextBaseline) { $0[.bottom] + 1 }
        VStack(alignment: .leading, spacing: 1) {
          Text(item.label).font(.subheadline).foregroundStyle(Ink.soft)
          Text(item.text).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      value.monospacedDigit()
    }
    .padding(.horizontal, FitsRoom.side)
    .padding(.vertical, 11)
    .frame(minHeight: Look.tap)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(item.label), \(item.value). \(item.text)")
  }
}

// MARK: - The nights

/// One thing about their nights: the last, and thirteen before it beside what’s usual. It opens their heart.
private struct FitsNightsRow: View {
  let nights: FitsReady.Nights
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 10))
    Button { native.open(nights.href) } label: {
      across {
        VStack(alignment: .leading, spacing: 0) {
          Text(nights.label).font(.subheadline).foregroundStyle(Ink.soft)
          Text(nights.value).font(.title2.weight(.bold)).tracking(-0.6).monospacedDigit().foregroundStyle(Ink.main)
          if let when = nights.when { Text(when).font(.footnote).foregroundStyle(Ink.soft) }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        FitsNightsShape(nights: nights).frame(width: 176, height: 62)
      }
      .padding(.horizontal, FitsRoom.side)
      .padding(.vertical, 8.5)
      .frame(maxWidth: .infinity, minHeight: Look.tap, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(nights.href, corner: 18)
    .accessibilityLabel(nights.says.hasPrefix(nights.label) ? nights.says : "\(nights.label), \(nights.says)")
  }
}

private struct FitsNightsShape: View {
  let nights: FitsReady.Nights
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let hard = FitsScale.of(nights.id), isDark = scheme == .dark, ink = FitsInk.of(hard, scheme), nights = nights, over: CGFloat = 12
    Canvas { context, size in
      var paint = context
      paint.translateBy(x: over, y: over)
      let wide = Double(size.width - over * 2), tall = Double(size.height - over * 2)
      if let band = nights.band {
        let its = FitsSums.usual(band.a, band.b, tall: tall), high = CGFloat(its.tall)
        paint.fill(Path(roundedRect: CGRect(x: 0, y: CGFloat(its.top), width: CGFloat(wide), height: high), cornerRadius: min(11, high / 2), style: .continuous), with: .color(ink.opacity(isDark ? 0.22 : 0.15)))
      }
      let spots = FitsSums.nights(nights.dots, wide: wide, tall: tall)
      // (the last of those that are known is the one that’s told in figures)
      let last = spots.lastIndex { $0 != nil }
      for (n, spot) in spots.enumerated() where n != last {
        guard let spot else { continue }
        paint.fill(Path(ellipseIn: CGRect(x: spot.x - 3.2, y: spot.y - 3.2, width: 6.4, height: 6.4)), with: .color(ink.opacity(isDark ? 0.75 : 0.7)))
      }
      if let last, let spot = spots[last] {
        paint.fill(Path(ellipseIn: CGRect(x: spot.x - 8.75, y: spot.y - 8.75, width: 17.5, height: 17.5)), with: .color(Room.ground))
        paint.fill(Path(ellipseIn: CGRect(x: spot.x - 6.25, y: spot.y - 6.25, width: 12.5, height: 12.5)), with: .color(ink))
      }
    }
    // (one that’s right at the top or the foot of it isn’t cut off)
    .padding(-over)
    .accessibilityHidden(true)
  }
}
