import SwiftUI

/// How fit they’d be: the line draws itself, over the one it was before, which is dotted. What’s easier is amber, and the race has its flag.
struct MindTraceView: View {
  let trace: MindTrace
  /// It’s one of the things under the picture, and smaller: green, with only a dot at the day it’s about.
  var isSmall = false

  private var curve: MindCurve { MindCurve(trace.points) }
  private var places: [Double] { [trace.now].compactMap { $0 } + (trace.dip ?? []) + (trace.flag.map { [$0.at] } ?? []) }
  private func along(_ place: Double) -> Double { MindSums.along(place, of: trace.points.count, among: places) }
  private var dip: (from: Double, to: Double)? { trace.dip.flatMap { $0.count == 2 && $0[1] > $0[0] ? (along($0[0]), along($0[1])) : nil } }

  var body: some View {
    let curve = curve, high: CGFloat = isSmall ? 130 : 210, over: CGFloat = isSmall ? 14 : 62
    MindDraws { drawn in
      GeometryReader { room in
        let size = CGSize(width: room.size.width, height: high)
        ZStack(alignment: .topLeading) {
          land(curve, drawn)
          lines(curve, drawn)
          if isSmall {
            if let at = trace.flag?.at ?? trace.now { MindMark(spot: MindTraceView.spot(curve, along(at), size), high: high).opacity(drawn) }
          } else {
            if let now = trace.now { MindDot().position(MindTraceView.spot(curve, along(now), size)).opacity(drawn > 0 ? 1 : 0) }
            if let flag = trace.flag { MindFlagView(label: flag.label, isLeft: along(flag.at) > 0.5).position(MindTraceView.spot(curve, along(flag.at), size)).opacity(drawn) }
          }
        }
        .frame(height: high)
        .padding(.top, over)
      }
    }
    .frame(height: high + over)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(trace.says)
    .accessibilityAddTraits(.isImage)
  }

  static func spot(_ curve: MindCurve, _ x: Double, _ size: CGSize) -> CGPoint { CGPoint(x: CGFloat(x) * size.width, y: size.height * CGFloat(1 - curve.at(x))) }

  private func land(_ curve: MindCurve, _ drawn: Double) -> some View {
    MindCurveShape(curve: curve, closes: true)
      .fill(LinearGradient(colors: [MindInks.ground.opacity(isSmall ? 0.1 : 0.35), MindInks.ground.opacity(isSmall ? 0.1 : 1)], startPoint: .top, endPoint: .bottom))
      .overlay { if isSmall { MindCurveShape(curve: curve, closes: true).fill(LinearGradient(colors: [MindInks.go.opacity(0.2), .clear], startPoint: .top, endPoint: .bottom)) } }
      .opacity(isSmall ? drawn : 1)
  }

  private func lines(_ curve: MindCurve, _ drawn: Double) -> some View {
    ZStack {
      if let was = trace.was, was.count > 1 {
        MindCurveShape(curve: MindCurve(was)).stroke(Color.white.opacity(0.6), style: StrokeStyle(lineWidth: 2.4, lineCap: .round, dash: [0.1, 7]))
      }
      MindCurveShape(curve: curve).trim(from: 0, to: drawn).stroke(isSmall ? MindInks.go : Color.white, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
      if let dip { MindCurveShape(curve: curve, from: dip.from, to: dip.to).trim(from: 0, to: drawn).stroke(MindInks.sun, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round)) }
    }
  }
}

/// The day a small line’s about, with a dashed line from it down to the foot.
private struct MindMark: View {
  let spot: CGPoint
  let high: CGFloat

  var body: some View {
    ZStack(alignment: .topLeading) {
      MindDrop(spot: spot, foot: high).stroke(MindInks.sun, style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [2.5, 5]))
      Circle().fill(MindInks.sun).frame(width: 15, height: 15).position(spot)
    }
  }
}

private struct MindDrop: Shape {
  let spot: CGPoint
  let foot: CGFloat
  func path(in rect: CGRect) -> Path {
    Path { path in
      path.move(to: spot)
      path.addLine(to: CGPoint(x: spot.x, y: foot))
    }
  }
}

/// Where they are now.
private struct MindDot: View {
  var body: some View {
    Circle().fill(Color.white).frame(width: 14, height: 14).overlay { Circle().strokeBorder(MindInks.dark.opacity(0.5), lineWidth: 2) }.background { Circle().fill(Color.white.opacity(0.3)).frame(width: 28, height: 28) }
  }
}

/// A flag on a line, with its words over it. Its foot’s where it’s put.
private struct MindFlagView: View {
  let label: String
  /// It flies to the left, with its words, where it’s near the end.
  let isLeft: Bool

  var body: some View {
    ZStack(alignment: .bottomLeading) {
      Capsule().fill(Color.white).frame(width: 2.4, height: 30)
      MindPennant().fill(MindInks.sun).frame(width: 17, height: 13).scaleEffect(x: isLeft ? -1 : 1).offset(x: isLeft ? -16.6 : 2, y: -17)
    }
    .frame(width: 2.4, height: 30, alignment: .bottomLeading)
    .overlay(alignment: isLeft ? .topTrailing : .topLeading) {
      if !label.isEmpty {
        Text(label).font(.subheadline.weight(.semibold)).foregroundStyle(Color.white).mindShade().fixedSize().offset(x: isLeft ? 8 : 0, y: -24)
      }
    }
    .offset(y: -15)
  }
}
private struct MindPennant: Shape {
  func path(in rect: CGRect) -> Path {
    Path { path in
      path.move(to: rect.origin)
      path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
      path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
      path.closeSubpath()
    }
  }
}

/// Bars that rise one after another: a season by its weeks, or a month by its days. One that was missed is only its outline.
struct MindBarsView: View {
  let bars: MindBars
  @State private var isUp = false
  @State private var wide: CGFloat = 361
  @Environment(\.accessibilityReduceMotion) private var still
  private static let high: CGFloat = 170

  private var says: String { bars.says }

  var body: some View {
    let laid = MindSums.bars(bars.items.count, wide: Double(wide), flag: bars.flag == true)
    ZStack(alignment: .bottomLeading) {
      ForEach(Array(bars.items.enumerated()), id: \.offset) { nth, bar in
        if nth < laid.starts.count {
          MindOneBar(bar: bar, wide: CGFloat(laid.wide), high: max(5, CGFloat(MindSums.within(bar.part)) * Self.high))
            .scaleEffect(y: isUp || still ? 1 : 0.001, anchor: .bottom)
            .opacity(isUp ? 1 : 0)
            .animation(still ? .easeOut(duration: 0.3) : .spring(response: 0.55, dampingFraction: 0.76).delay(min(0.9, Double(nth) * 0.03)), value: isUp)
            .offset(x: CGFloat(laid.starts[nth]))
        }
      }
      if bars.flag == true, let last = laid.starts.last {
        MindFlagView(label: "", isLeft: false).offset(x: CGFloat(last + laid.wide) + 12, y: 15).opacity(isUp ? 1 : 0).animation(.easeOut(duration: 0.4).delay(still ? 0 : 0.8), value: isUp)
      }
    }
    .frame(maxWidth: .infinity, alignment: .bottomLeading)
    .frame(height: Self.high + 24, alignment: .bottomLeading)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .padding(.horizontal, Room.side)
    .padding(.top, 26)
    .padding(.bottom, 14)
    .background(alignment: .bottom) {
      ZStack(alignment: .bottom) {
        MindHills(heights: [0.5, 0.62, 0.9, 0.7, 0.55, 0.66, 0.5, 0.42, 0.7, 0.86, 0.6]).fill(MindInks.ground.opacity(0.34)).frame(height: 116)
        MindHills(heights: [0.7, 0.5, 0.62, 0.86, 0.6, 0.44, 0.56, 0.74, 0.58, 0.5]).fill(LinearGradient(colors: [MindInks.ground.opacity(0.6), MindInks.ground], startPoint: .top, endPoint: .bottom)).frame(height: 78)
      }
    }
    .onAppear { isUp = true }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityAddTraits(.isImage)
  }
}

private struct MindOneBar: View {
  let bar: MindBars.Bar
  let wide: CGFloat
  let high: CGFloat

  var body: some View {
    let shape = UnevenRoundedRectangle(topLeadingRadius: min(5, wide / 2), bottomLeadingRadius: 2, bottomTrailingRadius: 2, topTrailingRadius: min(5, wide / 2), style: .continuous)
    let ink = MindInks.of(bar.ink, isWays: false)
    ZStack {
      if bar.missed == true { shape.strokeBorder(Color.white.opacity(0.75), style: StrokeStyle(lineWidth: 1.5, dash: [3, 3])) } else { shape.fill(ink) }
    }
    .frame(width: wide, height: high)
    .overlay(alignment: .top) { if let label = bar.label { Text(label).font(.caption2.weight(.semibold)).foregroundStyle(Color.white).fixedSize().offset(y: -16) } }
  }
}

/// A climb from the side, with what each part of it asks of them.
struct MindClimbView: View {
  let climb: MindClimb
  @Environment(\.dynamicTypeSize) private var type
  private static let high: CGFloat = 190, over: CGFloat = 64

  private var places: [Double] { climb.marks.flatMap { [$0.from, $0.to] } }
  private func along(_ place: Double) -> Double { MindSums.along(place, of: climb.heights.count, among: places) }

  var body: some View {
    let curve = MindCurve(climb.heights)
    MindDraws { drawn in
      GeometryReader { room in
        let size = CGSize(width: room.size.width, height: Self.high)
        ZStack(alignment: .topLeading) {
          MindCurveShape(curve: curve, closes: true).fill(LinearGradient(colors: [Glow.hex(0x1a2150), MindInks.ground], startPoint: .top, endPoint: .bottom))
          MindCurveShape(curve: curve).trim(from: 0, to: drawn).stroke(Color.white.opacity(0.85), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
          ForEach(Array(climb.marks.enumerated()), id: \.offset) { nth, mark in piece(mark, curve, drawn) }
          labels(curve, size).opacity(drawn)
        }
        .frame(height: Self.high)
        .padding(.top, Self.over)
      }
    }
    .frame(height: Self.high + Self.over)
    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(climb.says)
    .accessibilityAddTraits(.isImage)
  }

  private func piece(_ mark: MindClimb.Piece, _ curve: MindCurve, _ drawn: Double) -> some View {
    let from = along(mark.from), to = along(mark.to), ink = mark.hard > 1 ? Glow.hex(0xff7d62) : MindInks.sun
    return ZStack(alignment: .topLeading) {
      MindCurveShape(curve: curve, from: from, to: to, closes: true).fill(LinearGradient(colors: [ink.opacity(0.4), ink.opacity(0)], startPoint: .top, endPoint: .bottom)).opacity(drawn)
      MindCurveShape(curve: curve, from: from, to: to).trim(from: 0, to: drawn).stroke(ink, style: StrokeStyle(lineWidth: 6, lineCap: .round, lineJoin: .round))
    }
  }

  /// What each part’s called. (They’re laid out together, as where one goes is by how wide it is and where the others are.)
  private func labels(_ curve: MindCurve, _ size: CGSize) -> some View {
    let ends = climb.marks.map { mark in
      let from = along(mark.from), to = along(mark.to)
      return MindTraceView.spot(curve, from + (to - from) * 0.62, size)
    }
    return MindHillWords(ends: ends, curve: curve, top: -Self.over + 4) {
      ForEach(Array(climb.marks.enumerated()), id: \.offset) { _, mark in
        Text(mark.label).font(.subheadline.weight(.semibold)).foregroundStyle(Color.white).mindShade().fixedSize()
      }
    }
    .frame(width: size.width, height: size.height)
  }
}

private struct MindHillWords: Layout {
  let ends: [CGPoint]
  let curve: MindCurve
  let top: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { proposal.replacingUnspecifiedDimensions() }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    let wide = Double(max(1, bounds.width)), high = Double(bounds.height), sizes: [CGSize] = subviews.map { $0.sizeThatFits(.unspecified) }
    let places = MindSums.labels(
      ends.map { (x: Double($0.x), y: Double($0.y)) }, sizes: sizes.map { (wide: Double($0.width), high: Double($0.height)) }, top: Double(top), hill: { high * (1 - curve.at($0 / wide)) })
    for (n, view) in subviews.enumerated() where n < places.count {
      view.place(at: CGPoint(x: bounds.minX + CGFloat(places[n].x), y: bounds.minY + CGFloat(places[n].y)), anchor: .topLeading, proposal: .unspecified)
    }
  }
}

/// How hard a ride was, and what their heart did with it.
struct MindEffortView: View {
  let effort: MindEffort
  private static let high: CGFloat = 200

  private var count: Int { max(effort.bars.count, effort.heart.count) }
  /// How much of the picture the bars have: their heart’s over them.
  private static let share: Double = 0.62

  var body: some View {
    MindDraws { drawn in
      GeometryReader { room in
        let size = CGSize(width: room.size.width, height: Self.high), heart = MindBeats.raised(effort.heart)
        ZStack(alignment: .topLeading) {
          MindEfforts(bars: effort.bars, up: drawn * Self.share).fill(LinearGradient(colors: [Glow.hex(0xffb067), Glow.hex(0xf0693f).opacity(0.55)], startPoint: .top, endPoint: .bottom))
          MindBeatLine(heart: heart).trim(from: 0, to: drawn).stroke(MindInks.heart, style: StrokeStyle(lineWidth: 3.4, lineCap: .round, lineJoin: .round))
          ForEach(Array(effort.marks.enumerated()), id: \.offset) { nth, mark in label(mark, heart, size, isLast: nth == effort.marks.count - 1).opacity(drawn) }
        }
        .frame(height: Self.high)
        .padding(.top, 44)
      }
    }
    .frame(height: Self.high + 44)
    .background(alignment: .bottom) { LinearGradient(colors: [MindInks.ground.opacity(0), MindInks.ground], startPoint: .top, endPoint: .bottom).frame(height: 120) }
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(effort.says)
    .accessibilityAddTraits(.isImage)
  }

  /// What it was there, in plain figures, with a dot on the line at the last of them.
  private func label(_ mark: MindFlag, _ heart: [Double?], _ size: CGSize, isLast: Bool) -> some View {
    let last = Double(max(1, heart.count - 1)), said = MindSums.along(mark.at, of: count, among: effort.marks.map(\.at))
    let top = MindBeats.top(heart, said * last), x = top.map { Double($0) / last } ?? said, beat = top.flatMap { heart[$0] } ?? 0.5
    let across = CGFloat(x) * size.width, down = size.height * CGFloat(1 - beat)
    return ZStack(alignment: .topLeading) {
      if isLast { Circle().fill(MindInks.heart).frame(width: 14, height: 14).position(x: across, y: down) }
      Text(mark.label)
        .font(.headline)
        .monospacedDigit()
        .foregroundStyle(Color.white)
        .mindShade()
        .fixedSize()
        .position(x: min(size.width - 40, max(40, across)), y: down - 24)
    }
  }
}

/// All of the bars as one shape, which rise together.
private struct MindEfforts: Shape {
  let bars: [Double?]
  var up: Double
  var animatableData: Double {
    get { up }
    set { up = newValue }
  }
  func path(in rect: CGRect) -> Path {
    guard !bars.isEmpty else { return Path() }
    let each = rect.width / CGFloat(bars.count), wide = max(1, each * 0.72)
    return Path { path in
      for (n, bar) in bars.enumerated() {
        guard let bar else { continue }
        let high = CGFloat(MindSums.within(bar) * up) * rect.height
        path.addRoundedRect(in: CGRect(x: rect.minX + CGFloat(n) * each + (each - wide) / 2, y: rect.maxY - high, width: wide, height: high), cornerSize: CGSize(width: 1.2, height: 1.2))
      }
    }
  }
}
private struct MindBeatLine: Shape {
  let heart: [Double?]
  func path(in rect: CGRect) -> Path {
    let last = CGFloat(max(1, heart.count - 1))
    return Path { path in
      for run in MindBeats.runs(heart) {
        for (n, beat) in run.values.enumerated() {
          let spot = CGPoint(x: rect.minX + CGFloat(run.from + n) / last * rect.width, y: rect.maxY - CGFloat(MindSums.within(beat)) * rect.height)
          if n == 0 { path.move(to: spot) } else { path.addLine(to: spot) }
        }
      }
    }
  }
}
