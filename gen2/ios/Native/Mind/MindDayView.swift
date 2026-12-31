import SwiftUI

/// The day by the sun, over the lake: what’s on it, the rain along it, and what would go somewhere else, which travels there from where it is.
struct MindDayView: View {
  let day: MindDay
  /// Where each is drawn, once it’s set out from where it was.
  @State private var hours: [String: Double] = [:]
  @State private var rained: Double = 0
  @State private var wide: CGFloat = 361
  @State private var saidSize = CGSize(width: 40, height: 21)
  @Environment(\.accessibilityReduceMotion) private var still

  /// Room over the top of it for a time, from its top to its lower end, and under that.
  private static let over: CGFloat = 78, rise: CGFloat = 92, under: CGFloat = 34

  private var arc: MindArc { MindArc(hours: day.pins.map(\.at), up: day.up, down: day.down, wide: Double(wide), rise: Double(Self.rise)) }
  private var wets: [(from: Double, to: Double)] { (day.wet ?? []).compactMap { $0.count == 2 && $0[1] > $0[0] ? ($0[0], $0[1]) : nil } }

  var body: some View {
    let arc = arc
    ZStack(alignment: .topLeading) {
      Color.clear
      MindArcLine(arc: arc, from: arc.first, to: arc.last)
        .stroke(Color.white.opacity(0.75), style: StrokeStyle(lineWidth: 2.2, lineCap: .round, dash: [0.1, 7]))
      ForEach(Array(wets.enumerated()), id: \.offset) { _, wet in
        MindArcLine(arc: arc, from: wet.from, to: wet.to)
          .trim(from: 0, to: rained)
          .stroke(Glow.hex(0x7fbcf8), style: StrokeStyle(lineWidth: 6.5, lineCap: .round))
      }
      if let said = day.wetSaid, let wet = wets.first { rain(said, arc, wet) }
      ForEach(moves, id: \.key) { pin in
        if let from = day.pins.first(where: { $0.kind == .was && $0.id == pin.id })?.at {
          MindTrail(arc: arc, from: from, to: at(pin)).stroke(MindInks.sun, style: StrokeStyle(lineWidth: 6.5, lineCap: .round))
        }
      }
      ForEach(day.pins.filter { hours[$0.key] != nil || $0.kind == .was || hours.isEmpty }, id: \.key) { pin in
        MindPinView(pin: pin)
          .modifier(MindOnArc(arc: arc, hour: at(pin), lifted: pin.kind == .found ? 14 : 0))
          .transition(.opacity)
          .zIndex(pin.isLit ? 2 : pin.kind == .was ? 0 : 1)
      }
    }
    .offset(y: Self.over)
    .frame(height: Self.over + Self.rise + Self.under, alignment: .top)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { now in if abs(now - wide) > 0.5 { wide = now } }
    .padding(.horizontal, Room.side)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .onChange(of: day, initial: true) { _, _ in goes() }
    .onChange(of: wide) { _, _ in settle() }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(day.says)
    .accessibilityAddTraits(.isImage)
  }

  private var moves: [MindPin] { day.pins.filter { $0.kind == .new } }
  private func at(_ pin: MindPin) -> Double { hours[pin.key] ?? MindArc.from(pin, among: day.pins, last: [:]) }
  private var places: [String: Double] { Dictionary(arc.places(day.pins).map { ($0.key, $0.hour) }, uniquingKeysWith: { a, _ in a }) }

  /// What moves is seen where it was for a moment, and then goes.
  private func goes() {
    let to = places
    guard !still else {
      hours = to
      withAnimation(.easeOut(duration: 0.3)) { rained = 1 }
      return
    }
    if hours.isEmpty {
      var from = to
      for pin in moves { from[pin.key] = MindArc.from(pin, among: day.pins, last: [:]) }
      hours = from
    }
    let waits = moves.isEmpty ? 0 : 0.35
    withAnimation(.spring(response: 1, dampingFraction: 0.82).delay(waits)) { hours = to }
    withAnimation(.easeInOut(duration: 1).delay(0.25)) { rained = 1 }
  }
  private func settle() { hours = places }

  private func rain(_ said: String, _ arc: MindArc, _ wet: (from: Double, to: Double)) -> some View {
    let at = arc.words(from: wet.from, to: wet.to, size: (Double(saidSize.width), Double(saidSize.height)), pins: day.pins)
    return Text(said)
      .font(.callout.weight(.semibold))
      .foregroundStyle(Glow.hex(0xb4d8ff))
      .mindShade()
      .fixedSize()
      .onGeometryChange(for: CGSize.self) { $0.size } action: { now in saidSize = now }
      .position(x: CGFloat(at.x), y: CGFloat(at.y))
      .opacity(rained)
  }
}

/// A piece of the way the sun goes, all of it or from one hour to another.
struct MindArcLine: Shape {
  let arc: MindArc
  let from: Double
  let to: Double

  func path(in rect: CGRect) -> Path {
    Path { path in
      for (n, point) in arc.way(from: from, to: to).enumerated() {
        let spot = CGPoint(x: rect.minX + CGFloat(point.x), y: rect.minY + CGFloat(point.y))
        if n == 0 { path.move(to: spot) } else { path.addLine(to: spot) }
      }
    }
  }
}

/// How far something’s been moved, from where it was: it’s drawn out behind it as it goes.
private struct MindTrail: Shape {
  let arc: MindArc
  let from: Double
  var to: Double
  var animatableData: Double {
    get { to }
    set { to = newValue }
  }
  func path(in rect: CGRect) -> Path { MindArcLine(arc: arc, from: from, to: to).path(in: rect) }
}

/// Along the arc, and never straight across from one place on it to another.
private struct MindOnArc: ViewModifier, Animatable {
  let arc: MindArc
  var hour: Double
  /// What’s just been found is held up off the line, clear of what’s beside it.
  var lifted: CGFloat = 0
  var animatableData: Double {
    get { hour }
    set { hour = newValue }
  }
  func body(content: Content) -> some View { content.position(x: CGFloat(arc.x(hour)), y: CGFloat(arc.y(hour)) - lifted) }
}

private struct MindPinView: View {
  let pin: MindPin
  @State private var here = false
  @Environment(\.accessibilityReduceMotion) private var still

  private var across: CGFloat { pin.isLit ? 42 : 32 }

  var body: some View {
    ZStack {
      if pin.isLit { Circle().fill(MindInks.sun.opacity(0.32)).frame(width: 57, height: 57) }
      face
    }
    .overlay(alignment: .top) {
      if pin.kind == .found {
        // (its foot is over the disc’s own top, however large the letters are)
        Text(pin.time).font(.headline).monospacedDigit().foregroundStyle(Color.white).mindShade().fixedSize().frame(height: 0, alignment: .bottom).offset(y: -5)
      }
    }
    // (it grows out of its own place, and not from the middle of the day)
    .scaleEffect(here || still ? 1 : 0.4)
    .onAppear { withAnimation(.spring(response: 0.42, dampingFraction: 0.66)) { here = true } }
  }

  @ViewBuilder private var face: some View {
    let glyph = Image(systemName: MindGlyphs.symbol(pin.glyph)).font(.system(size: across * 0.46, weight: .semibold))
    if pin.kind == .was {
      glyph.foregroundStyle(Color.white.opacity(0.8)).frame(width: across, height: across).background(Color.white.opacity(0.14), in: Circle()).overlay { Circle().strokeBorder(Color.white.opacity(0.85), lineWidth: 1.8) }
    } else if let face = pin.face {
      FaceView(face, size: across).overlay { if pin.isLit { Circle().strokeBorder(MindInks.sun, lineWidth: 2.5) } }
    } else {
      glyph.foregroundStyle(MindInks.dark).frame(width: across, height: across).background(pin.isLit ? MindInks.sun : Glow.hex(0xf4f6fb), in: Circle()).shadow(color: MindInks.shade.opacity(0.3), radius: 5, y: 2)
    }
  }
}
