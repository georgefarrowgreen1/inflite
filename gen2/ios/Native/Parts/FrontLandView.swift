import SwiftUI

/// How the sky is, and the land under it.
struct FrontHue: Equatable {
  let sky: [(UInt32, CGFloat)]
  let body: UInt32
  let far: UInt32
  let line: UInt32

  static func == (a: FrontHue, b: FrontHue) -> Bool { a.body == b.body && a.far == b.far && a.line == b.line }

  static func of(_ mood: FrontLand.Mood) -> FrontHue {
    switch mood {
    case .spent: return FrontHue(sky: [(0x2a1330, 0), (0x6d2540, 0.36), (0xc4522f, 0.72), (0xf2a155, 0.98)], body: 0x3a1630, far: 0x7b2b3d, line: 0xffd9ae)
    case .done: return FrontHue(sky: [(0x2b2350, 0), (0x67487b, 0.4), (0xc97f74, 0.74), (0xf5c08a, 0.98)], body: 0x35264f, far: 0x7a5a80, line: 0xffe0b8)
    case .fresh: return FrontHue(sky: [(0x17407e, 0), (0x356fb0, 0.48), (0x8dbfe4, 0.78), (0xf6dcb4, 0.99)], body: 0x24517f, far: 0x5b8fbd, line: 0xffffff)
    case .rest: return FrontHue(sky: [(0x14233f, 0), (0x2f5570, 0.44), (0x7ea3a6, 0.76), (0xdcd2bb, 0.99)], body: 0x1d3c4c, far: 0x54808c, line: 0xf3ead8)
    case .race: return FrontHue(sky: [(0x432557, 0), (0x9c4a66, 0.46), (0xe89a4c, 0.78), (0xffdc98, 0.99)], body: 0x4a2440, far: 0x9a5560, line: 0xffffff)
    }
  }
}

/// Today’s one answer, over the last six weeks as mountains: as high as each day left them tired, a light for each big one, and today glowing at
/// the end. A finger along them says what a day was; pressed, the season opens.
struct LandView: View {
  let part: FrontLand
  let tall: CGFloat
  /// How far down its words begin.
  let top: CGFloat
  @State private var held: Int?
  @State private var drawn: Double = 0
  @State private var wide: CGFloat = 390
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  private var hue: FrontHue { .of(part.mood) }
  /// The one that’s held, for as long as there is one there: the page may have been made again with fewer.
  private var on: Int? { held.flatMap { part.days.indices.contains($0) ? $0 : nil } }
  private var lie: FrontLie { FrontLie(days: part.days.map(\.part), size: CGSize(width: wide, height: tall), crest: tall * 0.66) }

  var body: some View {
    ZStack(alignment: .topLeading) {
      LinearGradient(stops: hue.sky.map { .init(color: Glow.hex($0.0), location: $0.1) }, startPoint: .top, endPoint: .bottom)
      FrontRange(lie: lie, hue: hue, lights: part.days.map(\.light), drawn: still ? 1 : drawn, held: on)
      if let on { said(on) }
      FrontWords(part: part).padding(.top, top)
    }
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
    .contentShape(Rectangle())
    .onTapGesture { native.open(part.href) }
    .modifier(Slid { x in slide(x) })
    .onChange(of: shows, initial: true) { _, now in if now, drawn == 0 { withAnimation(still ? nil : .easeInOut(duration: 1.3)) { drawn = 1 } } }
    .onChange(of: part.days.count) { _, _ in held = nil }
    .sensoryFeedback(.selection, trigger: held) { _, now in now != nil }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.about)
    .accessibilityValue(on.map { "\(part.days[$0].label), \(part.days[$0].value)" } ?? "")
    .accessibilityAddTraits([.isHeader, .isButton])
    .accessibilityAdjustableAction { way in
      guard !part.days.isEmpty else { return }
      let last = part.days.count - 1, now = on ?? last
      held = way == .increment ? min(last, now + 1) : max(0, now - 1)
    }
    .accessibilityAction { native.open(part.href) }
  }

  private func slide(_ x: CGFloat?) {
    guard let x else {
      withAnimation(still ? nil : .easeOut(duration: 0.35)) { held = nil }
      return
    }
    held = FrontSums.day(Double(x), from: Double(lie.from), to: Double(lie.to), count: part.days.count)
  }

  private func said(_ n: Int) -> some View {
    let at = lie.on(n), day = part.days[n]
    return VStack(spacing: 0) {
      Text(day.value).font(.subheadline.weight(.bold))
      Text(day.label).font(.footnote.weight(.medium)).opacity(0.92)
    }
    .monospacedDigit()
    .lineLimit(1)
    .foregroundStyle(Color.white)
    .padding(.horizontal, 14)
    .padding(.vertical, 7)
    .background(Glow.hex(0x140e1e).opacity(0.72), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
    .fixedSize()
    .position(x: min(wide - 104, max(104, at.x)), y: at.y - 46)
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    .allowsHitTesting(false)
  }
}

private struct FrontWords: View {
  let part: FrontLand
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 40

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(part.title)
        .font(.system(size: large, weight: .bold))
        .tracking(-1.2)
        .lineSpacing(-3)
        .lineLimit(3)
        .minimumScaleFactor(0.7)
        .frame(maxWidth: large * 7.6, alignment: .leading)
      if let says = part.says { Text(says).font(.body.weight(.medium)).lineLimit(3).opacity(0.96) }
    }
    .fixedSize(horizontal: false, vertical: true)
    .foregroundStyle(Color.white)
    .shadow(color: Color.black.opacity(0.3), radius: 9, y: 1)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 20)
    // (they’re words on a picture: at the very largest they’d cover it, and VoiceOver has them all)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }
}

/// Where the land lies on its picture.
struct FrontLie {
  let days: [Double]
  let size: CGSize
  /// How far down the highest of it is.
  let crest: CGFloat

  var from: CGFloat { -12 }
  var to: CGFloat { size.width * 0.9 }
  private var foot: CGFloat { size.height - 40 }

  func y(_ part: Double) -> CGFloat { foot - (foot - crest) * CGFloat(part) }
  func x(_ i: Int) -> CGFloat { days.count < 2 ? to : from + (to - from) * CGFloat(i) / CGFloat(days.count - 1) }
  func on(_ i: Int) -> CGPoint { CGPoint(x: x(i), y: y(FrontSums.on(days, i))) }
  var ridge: [CGPoint] { days.indices.map { CGPoint(x: x($0), y: y(days[$0])) } }
  /// Down from today, for what nobody knows yet.
  var after: [CGPoint] {
    guard let last = ridge.last else { return [] }
    let left = size.width - last.x + 16
    return [last, CGPoint(x: last.x + left * 0.3, y: last.y + 10), CGPoint(x: last.x + left * 0.62, y: last.y + 32), CGPoint(x: last.x + left, y: last.y + 56)]
  }
  /// The same weeks again behind, farther off: the other way about, and lower.
  func behind(_ high: Double, up: CGFloat, flip: Bool, wide: CGFloat) -> [CGPoint] {
    let all = days.count > 1 ? days : Self.low
    let its = flip ? Array(all.reversed()) : all
    return its.indices.map { i in
      let x: CGFloat = -size.width * (flip ? 0.04 : 0.3) + size.width * wide * CGFloat(i) / CGFloat(its.count - 1)
      return CGPoint(x: x, y: y(its[i] * high) - up)
    }
  }
  /// Where there’s nothing to go by yet: a rise of its own.
  static let low: [Double] = (0..<30).map { i in 0.36 + 0.2 * sin(Double(i) / 29 * 6.2 + 0.4) }
}

/// A line that bends at each corner on its way to halfway to the next.
struct FrontCurve: Shape {
  let points: [CGPoint]
  var isClosed = false

  func path(in rect: CGRect) -> Path {
    var path = Path()
    guard points.count > 1 else { return path }
    path.move(to: points[0])
    for i in 1..<points.count {
      let a = points[i - 1], b = points[i], half = CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2)
      if i == 1 { path.addLine(to: half) } else { path.addQuadCurve(to: half, control: a) }
    }
    path.addLine(to: points[points.count - 1])
    if isClosed {
      path.addLine(to: CGPoint(x: points[points.count - 1].x, y: rect.maxY))
      path.addLine(to: CGPoint(x: points[0].x, y: rect.maxY))
      path.closeSubpath()
    }
    return path
  }
}

private struct FrontRange: View {
  let lie: FrontLie
  let hue: FrontHue
  let lights: [Double]
  let drawn: Double
  let held: Int?

  private var line: Color { Glow.hex(hue.line) }

  var body: some View {
    ZStack(alignment: .topLeading) {
      FrontCurve(points: lie.behind(0.92, up: 26, flip: true, wide: 1.36), isClosed: true).fill(Glow.hex(hue.far).opacity(0.45))
      FrontCurve(points: lie.behind(0.62, up: 8, flip: false, wide: 1.34), isClosed: true).fill(Glow.hex(hue.far).opacity(0.72))
      near
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  @ViewBuilder private var near: some View {
    let ridge = lie.ridge, after = lie.after
    if ridge.count > 1 {
      FrontCurve(points: ridge + after.dropFirst(), isClosed: true).fill(ground(ridge.map(\.y).min() ?? 0))
      FrontCurve(points: after)
        .stroke(line.opacity(0.85), style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: [0.1, 8]))
        .opacity(drawn >= 1 ? 1 : 0)
      FrontCurve(points: ridge)
        .trim(from: 0, to: drawn)
        .stroke(line, style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
      ForEach(lights.indices, id: \.self) { i in
        if lights[i] > 0.54, i < lights.count - 1 {
          Circle().fill(Color.white).frame(width: 4 + 4 * CGFloat(lights[i]), height: 4 + 4 * CGFloat(lights[i])).position(lie.on(i)).opacity(drawn >= 1 ? 1 : 0)
        }
      }
      today
    } else {
      FrontCurve(points: lie.behind(0.5, up: -14, flip: true, wide: 1.2), isClosed: true).fill(ground(lie.y(0.5)))
    }
  }

  /// Down into the page’s own colour, so that there’s no edge under it.
  private func ground(_ top: CGFloat) -> LinearGradient {
    let from = max(0, min(0.95, top / max(1, lie.size.height)))
    return LinearGradient(stops: [.init(color: Glow.hex(hue.body), location: from), .init(color: Glow.hex(hue.body), location: from + (1 - from) * 0.38), .init(color: Room.ground, location: 1)], startPoint: .top, endPoint: .bottom)
  }

  private var today: some View {
    let at = lie.on(held ?? lie.days.count - 1)
    return ZStack {
      RadialGradient(
        stops: [.init(color: Color.white.opacity(0.95), location: 0), .init(color: Glow.hex(0xffd7a4).opacity(0.75), location: 0.22), .init(color: Glow.hex(0xffb060).opacity(0), location: 1)],
        center: .center, startRadius: 0, endRadius: 46)
        .frame(width: 92, height: 92)
      Circle().fill(Color.white).frame(width: 15, height: 15)
    }
    .position(at)
    .opacity(drawn >= 1 ? 1 : 0)
  }
}
