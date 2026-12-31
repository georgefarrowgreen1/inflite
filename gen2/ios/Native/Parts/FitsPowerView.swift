import SwiftUI

/// Power: six petals, each what they can hold for so long inside the most it could be, and the session that would help most.
struct FitsPowerView: View {
  let page: FitsPiece<FitsPower>
  /// The petal that’s being read. Nil: all of them.
  @State private var on: String?
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ page: FitsPiece<FitsPower>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      let petal = got.petals.first { $0.id == on }
      FitsFlower(petals: got.petals, on: petal?.id) { id in withAnimation(still ? nil : Animation.small) { on = id == on ? nil : id } }.padding(.top, -4).fitsDraws(.power)
      FitsSay(title: petal?.title ?? got.title, text: petal == nil ? got.text : petal?.text)
      FitsUnder(page.now)
      if let helps = got.helps { FitsHelps(helps: helps) }
    }
    .onChange(of: shows) { _, now in if !now { on = nil } }
    .onAppear { if FitsHand.isHeldForItsPicture, let got = page.got { on = got.petals.first { $0.id == "300" }?.id } }
  }
}

/// The six, with a name and a figure at the end of each. In larger words than there’s room for on it, they’re rows under it.
private struct FitsFlower: View {
  let petals: [FitsPower.Petal]
  let on: String?
  /// Pressed: nil for the middle, or beyond them.
  let press: (String?) -> Void
  @ScaledMetric(relativeTo: .footnote) private var small: CGFloat = 14
  @ScaledMetric(relativeTo: .body) private var large: CGFloat = 18
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.colorScheme) private var scheme
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.verticalSizeClass) private var high

  /// Where each is on the one scale of colour, round from the top.
  private static let hues: [Double] = [1, 0.84, 0.68, 0.46, 0.24, 0.03]

  var body: some View {
    let wide = min(Double(Room.widest), hand?.wide ?? 390)
    let flower = FitsLines.Flower(wide: wide, scale: min(1, wide / 390, FitsSums.tall(330, room: hand?.tall ?? 700, isLow: high == .compact) / 330))
    let spots = type > .xLarge ? nil : FitsLines.labels(petals.indices.map { size($0) }, flower: flower, wide: wide)
    VStack(spacing: 14) {
      ZStack(alignment: .topLeading) {
        drawn(flower, wide)
        // (a swipe may begin on it: it’s only ever tapped)
        Color.clear.contentShape(Rectangle()).onTapGesture(coordinateSpace: .local) { spot in
          press(FitsLines.petal(under: FitsSums.Spot(Double(spot.x), Double(spot.y)), centre: flower.centre, long: flower.long).map { petals[$0].id })
        }
        .accessibilityHidden(true)
        if let spots { ForEach(petals.indices, id: \.self) { n in label(n).position(x: CGFloat(spots[n].x), y: CGFloat(spots[n].y)) } }
      }
      .frame(width: CGFloat(wide), height: CGFloat(flower.tall))
      .padding(.horizontal, -Room.side)
      if spots == nil { rows }
    }
    .frame(maxWidth: .infinity)
    .sensoryFeedback(.selection, trigger: on)
  }

  // MARK: The petals

  /// (they mix with each other inside a layer of their own, and never with what’s behind them)
  private func drawn(_ flower: FitsLines.Flower, _ wide: Double) -> some View {
    let middle = UnitPoint(x: 0.5, y: CGFloat(flower.centre.y / flower.tall)), isDark = scheme == .dark
    return ZStack {
      ForEach(petals.indices, id: \.self) { n in
        // (the one that’s being read has what it could be in its own colour, paler)
        let isOn = petals[n].id == on
        FitsPetal(angle: Double(n) * 60, flower: flower, share: 1).fill(isOn && petals[n].could != nil ? hinted(n) : FitsInk.ghost).opacity(on == nil || isOn ? 1 : 0.4)
      }
      ZStack {
        ForEach(petals.indices, id: \.self) { n in
          if let at = petals[n].at {
            let share = FitsLines.share(at), end = FitsSums.on(Double(n) * 60, centre: flower.centre, round: flower.long * share)
            FitsPetal(angle: Double(n) * 60, flower: flower, share: share)
              .fill(ink(Self.hues[n % 6], from: middle, to: UnitPoint(x: CGFloat(end.x / wide), y: CGFloat(end.y / flower.tall))))
              .scaleEffect(isDrawn ? 1 : 0.05, anchor: middle)
              .opacity(on == nil || petals[n].id == on ? 1 : 0.22)
              .blendMode(isDark ? .screen : .multiply)
          }
        }
      }
      .compositingGroup()
    }
    .accessibilityHidden(true)
  }
  private func hinted(_ n: Int) -> Color { FitsInk.of(Self.hues[n % 6], scheme).opacity(0.34) }
  /// Deeper at its heart in the dark and paler in the light, and itself from .72 of the way out.
  private func ink(_ hue: Double, from: UnitPoint, to: UnitPoint) -> LinearGradient {
    let isDark = scheme == .dark, its = FitsScale.ink(hue, dark: isDark)
    let heart = FitsScale.mix(its, isDark ? FitsScale.Ink(0x0a0b10) : FitsScale.Ink(0xffffff), isDark ? 0.5 : 0.45)
    let first = Color(red: heart.red, green: heart.green, blue: heart.blue)
    return LinearGradient(stops: [.init(color: first, location: 0), .init(color: FitsInk.of(hue, scheme), location: 0.72)], startPoint: from, endPoint: to)
  }

  // MARK: What each says

  /// How large one is on the picture: the top one and the foot one along one line, and those at the sides with the figure under the name.
  private func size(_ n: Int) -> (wide: Double, tall: Double) {
    let name = FitsWords.wide(petals[n].label, small, .semibold), figure = FitsWords.wide(petals[n].value ?? "–", large, .bold)
    return n % 3 == 0 ? (name + 7 + figure, Double(large) * 1.2) : (max(name, figure), Double(small + large) * 1.2)
  }

  private func label(_ n: Int) -> some View {
    let its = petals[n], isOn = its.id == on, isAcross = n % 3 == 0
    let across = isAcross ? AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 7)) : AnyLayout(VStackLayout(spacing: 0))
    return Button { press(its.id) } label: {
      across {
        Text(its.label).font(.system(size: small, weight: isOn ? .bold : .semibold)).foregroundStyle(isOn ? Ink.main : Ink.soft)
        Text(its.value ?? "–").font(.system(size: large, weight: .bold)).monospacedDigit().foregroundStyle(Ink.main)
        if isOn, isAcross { could(its, hinted(n)) }
      }
      .overlay(alignment: .bottom) { if isOn, !isAcross { could(its, hinted(n)).offset(y: small * 1.35) } }
      .lineLimit(1)
      .fixedSize()
      .opacity(on == nil || isOn ? 1 : 0.6)
      .frame(minWidth: 60, minHeight: Look.tap)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(its.says)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
  /// The most it could be, by the colour that shows it.
  @ViewBuilder private func could(_ its: FitsPower.Petal, _ ink: Color) -> some View {
    if let could = its.could {
      HStack(spacing: 4) {
        Circle().fill(ink).frame(width: 7, height: 7)
        Text(could).font(.system(size: small, weight: .semibold)).monospacedDigit().foregroundStyle(Ink.soft)
      }
      .fixedSize()
    }
  }

  private var rows: some View {
    VStack(spacing: 0) {
      ForEach(petals.indices, id: \.self) { n in
        let its = petals[n], isOn = its.id == on
        if n > 0 { Rectangle().fill(Ink.line).frame(height: 0.5).accessibilityHidden(true) }
        Button { press(its.id) } label: {
          let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
          across {
            HStack(spacing: 10) {
              Circle().fill(its.at == nil ? FitsInk.ghost : FitsInk.of(Self.hues[n % 6], scheme)).frame(width: 11, height: 11)
              Text(its.label).font(.body.weight(isOn ? .bold : .semibold)).foregroundStyle(Ink.main)
            }
            if !type.isAccessibilitySize { Spacer(minLength: 0) }
            if let could = its.could { Text(could).font(.subheadline).foregroundStyle(Ink.soft) }
            Text(its.value ?? "–").font(.body.weight(.bold)).foregroundStyle(Ink.main)
          }
          .monospacedDigit()
          .padding(.vertical, 8)
          .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
          .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.985))
        .accessibilityLabel(its.says)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .padding(.horizontal, FitsRoom.side)
  }
}

private struct FitsPetal: Shape {
  let angle: Double
  let flower: FitsLines.Flower
  var share: Double
  var animatableData: Double {
    get { share }
    set { share = newValue }
  }

  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.addLines(FitsLines.petal(angle, centre: flower.centre, long: flower.long, share: share).map { CGPoint(x: rect.minX + CGFloat($0.x), y: rect.minY + CGFloat($0.y)) })
    path.closeSubpath()
    return path
  }
}

/// The session that would help most: the one box on the seven. It opens the workout, and its button puts it on a day.
private struct FitsHelps: View {
  let helps: FitsPower.Helps
  @ScaledMetric(relativeTo: .title3) private var size: CGFloat = 20
  @ScaledMetric(relativeTo: .body) private var time: CGFloat = 18
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    VStack(alignment: .leading, spacing: 14) {
      Button { native.open(helps.href) } label: {
        VStack(alignment: .leading, spacing: 12) {
          across {
            Text(helps.name).font(.system(size: size, weight: .bold)).tracking(-0.4).multilineTextAlignment(.leading).frame(maxWidth: type.isAccessibilitySize ? nil : .infinity, alignment: .leading)
            HStack(alignment: .firstTextBaseline, spacing: 7) {
              Text(helps.time).font(.system(size: time, weight: .semibold)).monospacedDigit()
              // (with nothing to add it by, opening it is all there is)
              if helps.act == nil { Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft) }
            }
          }
          .foregroundStyle(Ink.main)
          PlanShape(pieces: helps.bits, gap: 3, round: 7, inks: { FitsInk.zone($0) }).frame(height: 38)
          if let text = helps.text { Text(text).font(.subheadline).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true) }
        }
        .contentShape(Rectangle())
      }
      .buttonStyle(Pressing(small: 0.985))
      .accessibilityElement(children: .ignore)
      .accessibilityLabel([helps.says, helps.text].compactMap { $0 }.joined(separator: ". "))
      .accessibilityAddTraits(.isButton)
      if let act = helps.act { ActButton(act, flat: true) }
    }
    .padding(.horizontal, 18)
    .padding(.top, 16)
    .padding(.bottom, 18)
    .card(26)
    .grows(helps.href, corner: 26)
  }
}
