import SwiftUI

/// The small picture of one of the seven, out of the page itself and by the same sums as its large one. All grey where there’s nothing to draw, so that no place in the bar ever moves.
struct FitsMini: View, Equatable {
  let id: FitsId
  let page: FitsMore?
  @Environment(\.colorScheme) private var scheme

  nonisolated static func == (a: FitsMini, b: FitsMini) -> Bool { a.id == b.id && a.page == b.page }

  /// It’s set out in 38 by 36, and drawn smaller.
  private var scale: CGFloat { id == .all ? 0.8 : 0.74 }

  var body: some View {
    let scheme = scheme, scale = scale, page = page, id = id
    Canvas { context, _ in
      var paint = context
      paint.scaleBy(x: scale, y: scale)
      let mini = FitsMiniDraw(scheme: scheme)
      switch page {
      case .all(let p)?: mini.lines(&paint, isGot: p.isGot)
      case .ready(let p)?: mini.arc(&paint, p.got?.score?.at)
      case .week(let p)?: mini.bars(&paint, p.got?.days)
      case .shape(let p)?: mini.curves(&paint, p.got?.spans.first)
      case .power(let p)?: mini.petals(&paint, p.got?.petals)
      case .race(let p)?: mini.weeks(&paint, p.got?.weeks)
      case .ride(let p)?: mini.way(&paint, p.got)
      case nil: mini.none(&paint, id)
      }
    }
    .frame(width: 38 * scale, height: 36 * scale)
    .accessibilityHidden(true)
  }
}

/// Each of them.
private struct FitsMiniDraw {
  let scheme: ColorScheme
  private typealias Spot = FitsSums.Spot

  private func ink(_ hard: Double) -> GraphicsContext.Shading { .color(FitsInk.of(hard, scheme)) }
  private var ghost: GraphicsContext.Shading { .color(FitsInk.ghost) }
  private func bar(_ x: Double, _ y: Double, _ wide: Double, _ tall: Double, _ round: Double) -> Path {
    Path(roundedRect: CGRect(x: x, y: y, width: wide, height: tall), cornerRadius: CGFloat(min(round, tall / 2, wide / 2)), style: .continuous)
  }

  /// (one that couldn’t be read)
  func none(_ paint: inout GraphicsContext, _ id: FitsId) {
    switch id {
    case .all: lines(&paint, isGot: false)
    case .ready: arc(&paint, nil)
    case .week: bars(&paint, nil)
    case .shape: curves(&paint, nil)
    case .power: petals(&paint, nil)
    case .race: weeks(&paint, nil)
    case .ride: way(&paint, nil)
    }
  }

  func lines(_ paint: inout GraphicsContext, isGot: Bool) {
    for (n, wide) in [24.0, 24, 15].enumerated() {
      var its = paint
      its.opacity = isGot && n > 0 ? 0.45 : 1
      its.fill(bar(7, 8 + Double(n) * 8, wide, 5, 2.5), with: isGot ? .style(Ink.main) : ghost)
    }
  }

  func arc(_ paint: inout GraphicsContext, _ at: Double?) {
    FitsArc.draw(&paint, FitsSums.arc(at ?? 0, [], apart: 0), centre: Spot(19, 21), round: 14.5, thick: 6, scheme: scheme, isEmpty: at == nil)
  }

  func bars(_ paint: inout GraphicsContext, _ days: [FitsWeek.Day]?) {
    guard let days else {
      for (n, tall) in [12.0, 16, 4, 14, 4, 12, 26].enumerated() { paint.fill(bar(Double(n) * 5.6, 34 - tall, 4.2, tall, 2), with: ghost) }
      return
    }
    for one in FitsSums.bars(days, tall: 32, most: 0.19, gap: 1, rest: 4) {
      let path = bar(Double(one.day) * 5.6, 2 + one.top, 4.2, one.tall, 2)
      switch one.sort {
      case .easy?: paint.fill(path, with: ink(FitsScale.easy))
      case .hard?: paint.fill(path, with: ink(FitsScale.hard))
      case .plain?: paint.fill(path, with: .color(FitsInk.plain))
      case nil:
        var its = paint
        its.opacity = 0.35
        its.fill(path, with: .style(Ink.main))
      }
    }
  }

  /// Only as far as today: there’s no room to say that the rest hasn’t been.
  func curves(_ paint: inout GraphicsContext, _ span: FitsSpan?) {
    var its = paint
    its.translateBy(x: 1, y: 2)
    guard var span, span.now > 0, let end = span.x[...span.now].last, end > 0 else {
      its.stroke(line([Spot(0, 25), Spot(9, 19), Spot(17, 21), Spot(26, 10), Spot(34, 6)]), with: ghost, style: round(3.4))
      return
    }
    // (as many places as can be told apart in it)
    let kept = FitsSums.few(span.now + 1, most: 18)
    span.x = kept.map { span.x[$0] / end }
    span.fit = kept.map { span.fit[$0] }
    span.tired = kept.map { span.tired[$0] }
    let two = FitsLines.spots(span, wide: 34, tall: 32, clear: 4)
    if two.tired.count > 1 { its.stroke(line(two.tired), with: ink(FitsScale.tired), style: round(2.1)) }
    its.stroke(line(two.fit), with: ink(FitsScale.fit), style: round(3.4))
    if let now = two.fit.last { its.fill(Path(ellipseIn: CGRect(x: now.x - 3.4, y: now.y - 3.4, width: 6.8, height: 6.8)), with: ink(FitsScale.fit)) }
  }
  private func round(_ wide: CGFloat) -> StrokeStyle { StrokeStyle(lineWidth: wide, lineCap: .round, lineJoin: .round) }
  private func line(_ spots: [Spot]) -> Path { FitsArc.line(spots) }

  func petals(_ paint: inout GraphicsContext, _ all: [FitsPower.Petal]?) {
    let centre = Spot(19, 18), inks: [Double] = [1, 0.84, 0.68, 0.46, 0.24, 0.03], isDark = scheme == .dark
    func outline(_ n: Int, _ share: Double) -> Path { shut(FitsLines.petal(Double(n) * 60, centre: centre, long: 17.5, share: share)) }
    for n in 0..<6 { paint.fill(outline(n, 1), with: ghost) }
    guard let all, all.count == 6 else { return }
    paint.drawLayer { layer in
      layer.blendMode = isDark ? .screen : .multiply
      for (n, petal) in all.enumerated() {
        guard let at = petal.at else { continue }
        let share = FitsLines.share(at), tip = FitsSums.on(Double(n) * 60, centre: centre, round: 17.5 * share)
        let hue = FitsScale.ink(inks[n], dark: isDark), start = isDark ? FitsScale.mix(hue, FitsScale.Ink(0x0a0b10), 0.5) : FitsScale.mix(hue, FitsScale.Ink(0xffffff), 0.45)
        let stops = [Gradient.Stop(color: Color(red: start.red, green: start.green, blue: start.blue), location: 0), Gradient.Stop(color: FitsInk.of(inks[n], scheme), location: 0.72)]
        layer.fill(outline(n, share), with: .linearGradient(Gradient(stops: stops), startPoint: CGPoint(x: centre.x, y: centre.y), endPoint: CGPoint(x: tip.x, y: tip.y)))
      }
    }
  }
  private func shut(_ spots: [Spot]) -> Path {
    var path = Path()
    path.addLines(spots.map { CGPoint(x: $0.x, y: $0.y) })
    path.closeSubpath()
    return path
  }

  func weeks(_ paint: inout GraphicsContext, _ all: [FitsRace.Week]?) {
    guard let all, !all.isEmpty else {
      for (n, high) in [0.34, 0.46, 0.6, 0.8, 1, 0.55].enumerated() { paint.fill(bar(3 + Double(n) * 5.6, 32 - high * 28, 4, high * 28, 2), with: ghost) }
      return
    }
    let six = FitsSums.six(all), from = 3 + Double(6 - six.count) * 2.8
    for (n, week) in six.enumerated() {
      let tall = max(4, week.high * 28)
      paint.fill(bar(from + Double(n) * 5.6, 32 - tall, 4, tall, 2), with: week.phase.map { ink(FitsScale.of($0)) } ?? .color(FitsInk.plain))
    }
  }

  func way(_ paint: inout GraphicsContext, _ ride: FitsRide?) {
    guard let way = ride?.way else {
      if let bits = ride?.bits, !bits.isEmpty { return session(&paint, bits) }
      paint.stroke(Path(ellipseIn: CGRect(x: 3.5, y: 8, width: 31, height: 20)), with: ride == nil ? ghost : .color(FitsInk.plain), lineWidth: 3.3)
      return
    }
    let road = FitsLines.ribbon(way, wide: FitsLines.ribbonRoom.wide, tall: FitsLines.ribbonRoom.tall).road, kept = FitsSums.few(road.count, most: 60)
    let x0 = road.map(\.x).min() ?? 0, x1 = road.map(\.x).max() ?? 1, y0 = road.map(\.y).min() ?? 0, y1 = road.map(\.y).max() ?? 1
    // (a little taller than it is, as it’s so small, and never more than there’s room for)
    let across = min(34.5 / max(1, x1 - x0), 32 / max(1, y1 - y0)), down = min(across * 1.43, 32 / max(1, y1 - y0))
    func at(_ n: Int) -> CGPoint { CGPoint(x: 19 + (road[n].x - (x0 + x1) / 2) * across, y: 18 + (road[n].y - (y0 + y1) / 2) * down) }
    for (a, b) in zip(kept, kept.dropFirst()) {
      let hard: Double? = way.hard.flatMap { $0[a] }
      var path = Path()
      path.move(to: at(a))
      path.addLine(to: at(b))
      paint.stroke(path, with: hard.map { ink($0) } ?? .color(FitsInk.plain), style: round(3.3))
    }
  }
  /// Indoors: how it was made up.
  private func session(_ paint: inout GraphicsContext, _ bits: [PlanPiece]) {
    for box in PlanLay(bits, wide: 34, tall: 26, gap: 1).boxes {
      paint.fill(bar(2 + box.x, 31 - box.tall, max(1, box.wide), box.tall, 1.5), with: .color(FitsInk.zone(box.zone)))
    }
  }
}

/// The arc, small and large, and the lines through places: as the pictures of these pages were drawn.
enum FitsArc {
  /// Each part’s ghost, and what’s lit of it, whose colour changes as it goes round: in short strokes, as no gradient goes round by itself. `inks`: each part’s own place on the scale,
  /// which it has by the time it’s apart.
  static func draw(
    _ paint: inout GraphicsContext, _ parts: [FitsSums.Part], centre: FitsSums.Spot, round: Double, thick: CGFloat, scheme: ColorScheme, isEmpty: Bool = false, inks: [Double] = [], apart: Double = 0
  ) {
    func arc(_ from: Double, _ to: Double) -> Path {
      var path = Path()
      // (0 degrees is its top here, and at the right for a Path)
      path.addArc(center: CGPoint(x: centre.x, y: centre.y), radius: CGFloat(round), startAngle: .degrees(from - 90), endAngle: .degrees(max(from + 0.01, to) - 90), clockwise: false)
      return path
    }
    let isApart = apart > 0 && inks.count == parts.count, soft = StrokeStyle(lineWidth: thick, lineCap: .round), flat = StrokeStyle(lineWidth: thick, lineCap: .butt)
    // What’s behind: one grey, which gives way to each part’s own
    var behind = paint
    behind.opacity = isApart ? 1 - apart : 1
    behind.stroke(arc(-FitsSums.turn, FitsSums.turn), with: .color(FitsInk.ghost), style: soft)
    if isApart {
      for (part, ink) in zip(parts, inks) { paint.stroke(arc(part.from, part.to), with: .color(FitsInk.of(ink, scheme).opacity((scheme == .dark ? 0.24 : 0.2) * apart)), style: soft) }
    }
    guard !isEmpty else { return }
    for (n, part) in parts.enumerated() where part.litTo > part.litFrom {
      func ink(_ share: Double) -> GraphicsContext.Shading {
        let hue = RoomsSums.between(part.hues.0, part.hues.1, share), its = FitsScale.ink(hue, dark: scheme == .dark)
        let now = isApart ? FitsScale.mix(its, FitsScale.ink(inks[n], dark: scheme == .dark), apart) : its
        return .color(Color(red: now.red, green: now.green, blue: now.blue))
      }
      let long = part.litTo - part.litFrom, count = max(4, Int((long * (round > 40 ? 0.6 : 0.2)).rounded()))
      // (round at its two ends. While they’re still one, only what’s at the ends of all of it is)
      paint.stroke(arc(part.litFrom, part.litFrom), with: ink(0), style: soft)
      paint.stroke(arc(part.litTo, part.litTo), with: ink(1), style: soft)
      for step in 0..<count {
        let a = Double(step) / Double(count), b = min(1, (Double(step) + 1.6) / Double(count))
        paint.stroke(arc(part.litFrom + long * a, part.litFrom + long * b), with: ink(a), style: flat)
      }
    }
  }

  /// A curve through every place.
  static func line(_ spots: [FitsSums.Spot]) -> Path {
    var path = Path()
    guard let first = spots.first else { return path }
    path.move(to: CGPoint(x: first.x, y: first.y))
    for bend in FitsLines.curve(spots) { path.addCurve(to: CGPoint(x: bend.to.x, y: bend.to.y), control1: CGPoint(x: bend.first.x, y: bend.first.y), control2: CGPoint(x: bend.second.x, y: bend.second.y)) }
    return path
  }
}
