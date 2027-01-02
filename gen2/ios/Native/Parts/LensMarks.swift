import SwiftUI

/// The colours of the rebuilt pictures: the scale Fitness has, and the same one paled towards the page for what the lens isn’t on.
@MainActor enum LensInk {
  private static func ground(_ dark: Bool) -> FitsScale.Ink { dark ? FitsScale.Ink(0x0a0b10) : FitsScale.Ink(0xf2f2f7) }
  private static func colour(_ ink: FitsScale.Ink) -> Color { Color(red: ink.red, green: ink.green, blue: ink.blue, opacity: ink.clear) }
  private static func plain(_ dark: Bool) -> FitsScale.Ink { dark ? FitsScale.Ink(0x6f7280) : FitsScale.Ink(0xb4b6c4) }

  /// `lit` 1: as it is. 0: paled. (Solid, so that the lens behind it doesn’t show through)
  /// `low`: how much of it’s left at 0, where that isn’t what it usually is.
  static func of(_ hard: Double?, _ scheme: ColorScheme, lit: Double = 1, low: Double? = nil) -> Color {
    let dark = scheme == .dark, full = hard.map { FitsScale.ink($0, dark: dark) } ?? plain(dark)
    guard lit < 1 else { return colour(full) }
    let low: Double = low ?? (dark ? 0.46 : 0.42)
    return colour(FitsScale.mix(ground(dark), full, low + (1 - low) * max(0, lit)))
  }
  /// A line that changes colour as it goes: every stop has one of its own, as how steep a road is there. Nil: it’s one colour all along.
  static func along(_ part: DeepPart, _ room: LensRoom, _ scheme: ColorScheme) -> GraphicsContext.Shading? {
    guard part.mark == .curve, part.stops.count > 1, part.stops.allSatisfy({ $0.ink != nil }), room.wide > 0 else { return nil }
    let stops = part.stops.map { Gradient.Stop(color: of($0.ink, scheme), location: CGFloat(min(1, max(0, room.x(at: $0.at) / room.wide)))) }
    return .linearGradient(Gradient(stops: stops), startPoint: .zero, endPoint: CGPoint(x: room.wide, y: 0))
  }
  /// Last year’s, behind this year’s.
  static func behind(_ scheme: ColorScheme) -> Color { scheme == .dark ? Glow.hex(0x4b4d5a) : Glow.hex(0xcfd1dc) }
  static func page(_ scheme: ColorScheme) -> Color { scheme == .dark ? .black : Room.ground }
}

/// A picture’s lines and where everything on it is, worked out once for how wide it is.
struct LensDrawing: Equatable {
  var part: DeepPart
  var room: LensRoom
  /// One for each of its values that’s a line.
  var lines: [[[LensRoom.Spot]]]
  /// What a band’s name keeps clear of, where there is one.
  var named: [LensSums.Drawn]

  init(_ part: DeepPart, wide: Double, tall: Double) {
    let room = LensRoom(part, wide: wide, tall: tall)
    self.part = part
    self.room = room
    switch part.mark {
    case .curve, .hills, .ribbon:
      let many = part.mark == .ribbon ? 3 : part.mark == .hills ? 2 : part.inks.count
      lines = (0..<many).map { n in room.lines(part.stops.map { $0.values.indices.contains(n) ? $0.values[n] : nil }) }
    case .steps: lines = [[room.treads(part.stops.map { $0.values.first ?? nil })]]
    default: lines = []
    }
    named = part.band?.label == nil ? [] : room.drawn(part, lines)
  }
  /// `hills`: there’s one in front of the other, and not only the one.
  var isTwo: Bool { part.mark != .hills || part.figs.count != 1 }
  /// How high one of its lines is there. Nil where it isn’t known.
  func height(_ n: Int, at x: Double) -> Double? {
    guard lines.indices.contains(n) else { return nil }
    for piece in lines[n] {
      guard let first = piece.first, let last = piece.last, first.x - 6 <= x, last.x + 6 >= x else { continue }
      return FitsLines.height(piece, at: min(last.x, max(first.x, x)), bend: part.mark == .ribbon ? 0.15 : 0.18) ?? first.y
    }
    return nil
  }
  static func == (a: LensDrawing, b: LensDrawing) -> Bool { a.room == b.room && a.part == b.part }
}

/// Keeps the last one, so that a finger going along it has nothing worked out again.
@MainActor final class LensKept {
  private var last: LensDrawing?

  func of(_ part: DeepPart, wide: Double, tall: Double) -> LensDrawing {
    if let last, last.room.wide == max(1, wide), last.room.tall == max(90, tall), last.part == part { return last }
    let its = LensDrawing(part, wide: wide, tall: tall)
    last = its
    return its
  }
}

extension Path {
  /// Through every one of them, as a line bends.
  init(bent all: [LensRoom.Spot], bend: Double = 0.18) {
    self.init()
    guard let first = all.first else { return }
    move(to: CGPoint(x: first.x, y: first.y))
    bends(all, bend: bend)
  }
  mutating func bends(_ all: [LensRoom.Spot], bend: Double) {
    for its in FitsLines.curve(all, bend: bend) { addCurve(to: CGPoint(x: its.to.x, y: its.to.y), control1: CGPoint(x: its.first.x, y: its.first.y), control2: CGPoint(x: its.second.x, y: its.second.y)) }
  }
  /// What’s between two lines.
  init(between up: [LensRoom.Spot], and low: [LensRoom.Spot], bend: Double = 0.15) {
    self.init(bent: up, bend: bend)
    guard let last = low.last else { return }
    addLine(to: CGPoint(x: last.x, y: last.y))
    let bends = FitsLines.curve(low, bend: bend)
    for i in bends.indices.reversed() {
      let its = bends[i], to = low[i]
      addCurve(to: CGPoint(x: to.x, y: to.y), control1: CGPoint(x: its.second.x, y: its.second.y), control2: CGPoint(x: its.first.x, y: its.first.y))
    }
    closeSubpath()
  }
  /// In steps, with its corners rounded.
  init(steps all: [LensRoom.Spot], round: Double = 9) {
    self.init()
    guard let first = all.first else { return }
    move(to: CGPoint(x: first.x, y: first.y))
    var i = 1
    while i < all.count {
      let a = all[i]
      guard i + 1 < all.count, all[i + 1].x == a.x, all[i + 1].y != a.y else {
        addLine(to: CGPoint(x: a.x, y: a.y))
        i += 1
        continue
      }
      let b = all[i + 1], before = a.x - all[i - 1].x, after = i + 2 < all.count ? all[i + 2].x - a.x : round
      let r = max(0, min(round, before / 2, after / 2))
      addLine(to: CGPoint(x: a.x - r, y: a.y))
      addCurve(to: CGPoint(x: b.x + r, y: b.y), control1: CGPoint(x: a.x, y: a.y), control2: CGPoint(x: b.x, y: b.y))
      i += 2
    }
  }
  /// Down to the foot, to be filled.
  func down(to foot: Double, from first: LensRoom.Spot, last: LensRoom.Spot) -> Path {
    var its = self
    its.addLine(to: CGPoint(x: last.x, y: foot))
    its.addLine(to: CGPoint(x: first.x, y: foot))
    its.closeSubpath()
    return its
  }
}

/// Bars, and the blocks of a session: they move apart and light up as the lens goes by, and grow from their foot once.
struct LensBars: View, Animatable {
  let drawing: LensDrawing
  let scheme: ColorScheme
  /// Only this of their parts is lit.
  let only: Int?
  /// The stop that’s picked, for blocks.
  let near: Int
  /// How far through that one a finger is, 0 to 1, where there’s something to say of it.
  var through: Double?
  var place: Double
  var grown: Double
  var animatableData: AnimatablePair<Double, Double> {
    get { AnimatablePair(place, grown) }
    set { (place, grown) = (newValue.first, newValue.second) }
  }

  var body: some View {
    Canvas { context, size in
      switch drawing.part.mark {
      case .blocks: blocks(context)
      case .twin: twin(context)
      default: bars(context)
      }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  private func up(_ y: Double, _ tall: Double) -> (y: Double, tall: Double) {
    let foot = drawing.room.foot
    return (foot - (foot - y) * grown, tall * grown)
  }
  private func fill(_ context: GraphicsContext, _ x: Double, _ y: Double, _ wide: Double, _ tall: Double, _ round: Double, _ ink: Color) {
    let r = CGFloat(min(round, wide / 2, tall / 2))
    context.fill(Path(roundedRect: CGRect(x: x - wide / 2, y: y, width: wide, height: max(0.5, tall)), cornerRadius: r, style: .continuous), with: .color(ink))
  }

  private func bars(_ context: GraphicsContext) {
    let room = drawing.room, part = drawing.part
    for (i, stop) in part.stops.enumerated() {
      let lit = room.picked(i, place: place), wide = room.bar + (room.barPicked - room.bar) * lit, x = room.x(bar: i, place: place), round = 3.5 + 1.5 * lit
      for piece in room.pieces(stop.values) {
        let its = up(piece.y, piece.tall)
        let isOut = only != nil && only != piece.part && piece.part >= 0
        let hard: Double? = part.inks.indices.contains(piece.part) ? part.inks[piece.part] : nil
        let ink: Color = piece.part < 0 || isOut ? FitsInk.ghost : LensInk.of(hard, scheme, lit: only == nil ? lit : max(lit, 0.45))
        fill(context, x, its.y, wide, its.tall, round, ink)
      }
    }
  }
  private func twin(_ context: GraphicsContext) {
    let room = drawing.room, part = drawing.part
    for (i, stop) in part.stops.enumerated() {
      let lit = room.picked(i, place: place), x = room.x(bar: i, place: place)
      if let was = stop.values[1], was > 0, only != 0 {
        let its = up(room.y(was), room.foot - room.y(was))
        fill(context, x, its.y, room.bar, its.tall, 9, LensInk.behind(scheme))
      }
      guard only != 1 else { continue }
      if let now = stop.values[0], now > 0 {
        let its = up(room.y(now), room.foot - room.y(now))
        fill(context, x, its.y, room.bar * 0.52, its.tall, 6, LensInk.of(part.inks.first ?? nil, scheme, lit: lit, low: scheme == .dark ? 0.5 : 0.55))
      } else if (stop.values[1] ?? 0) <= 0 {
        fill(context, x, room.foot - 4, room.bar * 0.52, 4, 2, FitsInk.ghost)
      }
    }
  }
  private func blocks(_ context: GraphicsContext) {
    let room = drawing.room, part = drawing.part
    for (i, stop) in part.stops.enumerated() {
      let from = room.x(at: room.ats[i]), to = room.x(at: min(1, room.ats[i] + (room.wides.indices.contains(i) ? room.wides[i] : 0)))
      let wide = max(2, to - from - 4), a = up(room.y(stop.values[0] ?? 0), 0).y, b = up(room.y(stop.values[1] ?? stop.values[0] ?? 0), 0).y
      let r = min(15, max(4, wide * 0.27), wide / 2, max(1, (room.foot - max(a, b)) / 2))
      var its = Path()
      its.move(to: CGPoint(x: from + 2 + r, y: room.foot - r))
      its.addLine(to: CGPoint(x: from + 2 + r, y: a + r))
      its.addLine(to: CGPoint(x: from + 2 + wide - r, y: b + r))
      its.addLine(to: CGPoint(x: from + 2 + wide - r, y: room.foot - r))
      its.closeSubpath()
      let ink = LensInk.of(stop.ink, scheme, lit: i == near ? 1 : 0)
      context.fill(its, with: .color(ink))
      // (its corners are the line round it)
      context.stroke(its, with: .color(ink), style: StrokeStyle(lineWidth: CGFloat(r * 2), lineCap: .round, lineJoin: .round))
      if i == near, let through {
        // (where they are in it, as what’s said is what’s left from there)
        let x = from + 5 + (wide - 6) * RoomsSums.within(through), high = a + (b - a) * through + 9
        if room.foot - 9 > high { context.stroke(Path { $0.move(to: CGPoint(x: x, y: high)); $0.addLine(to: CGPoint(x: x, y: room.foot - 9)) }, with: .color(.white), style: StrokeStyle(lineWidth: 3, lineCap: .round)) }
      }
      guard i == near, let line = stop.line, line.count > 1, grown >= 1 else { continue }
      let all: [LensRoom.Spot] = line.enumerated().map { n, v in LensRoom.Spot(from + 8 + Double(n) / Double(line.count - 1) * (wide - 16), room.y(v)) }
      let pink = LensInk.of(FitsScale.tired, scheme)
      context.stroke(Path(bent: all), with: .color(pink), style: StrokeStyle(lineWidth: 3.6, lineCap: .round, lineJoin: .round))
      if let last = all.last { context.fill(Path(ellipseIn: CGRect(x: last.x - 5.5, y: last.y - 5.5, width: 11, height: 11)), with: .color(pink)) }
    }
  }
}

/// What’s behind everything, the lens too: a band, a stretch of the day, where it usually is, and what’s under a line.
struct LensGround: View, Equatable {
  let drawing: LensDrawing
  let scheme: ColorScheme
  let only: Int?
  nonisolated static func == (a: LensGround, b: LensGround) -> Bool { a.scheme == b.scheme && a.only == b.only && a.drawing == b.drawing }

  private var dark: Bool { scheme == .dark }

  var body: some View {
    Canvas { context, size in
      band(context)
      spans(context)
      usual(context)
      washes(context)
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  private func band(_ context: GraphicsContext) {
    guard let band = drawing.part.band else { return }
    let room = drawing.room, y = room.y(band.high), tall = max(3, room.y(band.low) - y)
    // (what an effort was to be is the colour of a hard one)
    let ink: Color = room.mark == .blocks ? LensInk.of(0.84, scheme).opacity(0.2) : FitsInk.ghost
    context.fill(Path(CGRect(x: 0, y: y, width: room.wide, height: tall)), with: .color(ink))
  }
  private func spans(_ context: GraphicsContext) {
    let room = drawing.room, ink: Color = dark ? .white : .black
    guard room.mark != .hills else { return }
    for span in drawing.part.spans ?? [] {
      let from = room.x(at: span.from), to = max(from + 3, room.x(at: span.to)), top = room.mark == .ribbon ? 28.0 : room.lensTop
      let shade = Gradient(colors: [ink.opacity(dark ? 0.2 : 0.12), ink.opacity(dark ? 0.07 : 0.04)])
      context.fill(Path(roundedRect: CGRect(x: from, y: top, width: to - from, height: room.ground - top), cornerRadius: CGFloat(min(9, (to - from) / 2)), style: .continuous), with: .linearGradient(shade, startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: room.ground)))
    }
  }
  private func usual(_ context: GraphicsContext) {
    guard let usual = drawing.part.usual else { return }
    let room = drawing.room, hard = drawing.part.inks.first ?? nil, ink = LensInk.of(hard, scheme)
    let low = room.even(usual.low), middle = room.even(usual.middle), high = room.even(usual.high)
    let inLow = zip(low, middle).map { LensRoom.Spot($0.x, ($0.y + $1.y) / 2) }, inHigh = zip(high, middle).map { LensRoom.Spot($0.x, ($0.y + $1.y) / 2) }
    context.fill(Path(between: high, and: low), with: .color(ink.opacity(dark ? 0.11 : 0.08)))
    context.fill(Path(between: inHigh, and: inLow), with: .color(ink.opacity(dark ? 0.13 : 0.09)))
    let isAlone = drawing.part.stops.isEmpty
    context.stroke(Path(bent: middle), with: .color(ink.opacity(dark ? 0.6 : 0.5)), style: StrokeStyle(lineWidth: isAlone ? 2.6 : 4, lineCap: .round, lineJoin: .round, dash: isAlone ? [0.1, 8] : []))
  }
  /// Under the first line, paler further down.
  private func washes(_ context: GraphicsContext) {
    let room = drawing.room, mark = drawing.part.mark
    if mark == .hills { return hills(context) }
    guard mark == .curve || mark == .steps, only == nil || only == 0, let pieces = drawing.lines.first else { return }
    let ink = LensInk.of(drawing.part.inks.first ?? nil, scheme), most: Double = mark == .steps ? 0.42 : dark ? 0.46 : 0.34
    for piece in pieces where piece.count > 1 {
      guard let first = piece.first, let last = piece.last else { continue }
      let line = mark == .steps ? Path(steps: piece) : Path(bent: piece), top = piece.map(\.y).min() ?? room.top
      if let along = LensInk.along(drawing.part, room, scheme) {
        // (the colour goes along it, and it fades down a layer at a time: two gradients can’t be one)
        context.drawLayer { its in
          its.fill(line.down(to: room.ground, from: first, last: last), with: along)
          its.blendMode = .destinationIn
          its.fill(Path(CGRect(x: 0, y: 0, width: room.wide, height: room.ground)), with: .linearGradient(Gradient(colors: [Color.black.opacity(most), Color.black.opacity(0)]), startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: room.ground)))
        }
        continue
      }
      context.fill(line.down(to: room.ground, from: first, last: last), with: .linearGradient(Gradient(colors: [ink.opacity(most), ink.opacity(0)]), startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: room.ground)))
    }
  }
  /// The further range, violet, and over it the nearer, gold, each thinning out to the page at its foot; and the days it’s about, as light falling on them.
  private func hills(_ context: GraphicsContext) {
    let room = drawing.room, inks = drawing.part.inks, page = LensInk.page(scheme)
    for (n, pieces) in drawing.lines.enumerated() where n == 0 || drawing.isTwo {
      let hard: Double? = inks.indices.contains(n) ? inks[n] : nil, ink = LensInk.of(hard, scheme), isOut = only != nil && only != n
      let high: Double = n == 0 ? (dark ? 0.5 : 0.42) : dark ? 0.68 : 0.8, middle = high * (n == 0 ? 0.57 : dark ? 0.62 : 0.7)
      for piece in pieces where piece.count > 1 {
        guard let first = piece.first, let last = piece.last else { continue }
        let line = Path(bent: piece), area = line.down(to: room.foot, from: first, last: last)
        let from = CGPoint(x: 0, y: room.top), to = CGPoint(x: 0, y: room.foot)
        // (the nearer one hides the further)
        if n > 0 { context.fill(area, with: .linearGradient(Gradient(stops: [.init(color: page, location: 0), .init(color: page, location: 0.45), .init(color: page.opacity(0), location: 1)]), startPoint: from, endPoint: to)) }
        let most = isOut ? 0.2 : 1
        context.fill(area, with: .linearGradient(Gradient(stops: [.init(color: ink.opacity(high * most), location: 0), .init(color: ink.opacity(middle * most), location: 0.45), .init(color: ink.opacity(0), location: 1)]), startPoint: from, endPoint: to))
        if n == 0, drawing.isTwo { context.stroke(line, with: .color(isOut ? FitsInk.ghost : ink.opacity(dark ? 0.85 : 0.7)), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round)) }
      }
    }
    for span in drawing.part.spans ?? [] {
      let from = room.x(at: span.from), to = max(from + 12, room.x(at: span.to)), wide = to - from
      let top = max(2, (drawing.height(0, at: from) ?? room.top) - 14), light = Color.white
      let shade = Gradient(stops: [.init(color: light.opacity(0), location: 0), .init(color: light.opacity(dark ? 0.17 : 0.44), location: 0.28), .init(color: light.opacity(dark ? 0.02 : 0.1), location: 1)])
      context.fill(Path(roundedRect: CGRect(x: from, y: top, width: wide, height: room.foot - top), cornerRadius: CGFloat(wide / 2), style: .continuous), with: .linearGradient(shade, startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: room.foot)))
    }
  }
}

/// The lines themselves, and the scatter of dots, over the lens. (Equal to itself while a finger’s on it, so it’s drawn once)
struct LensLines: View, Equatable {
  let drawing: LensDrawing
  let scheme: ColorScheme
  let only: Int?
  nonisolated static func == (a: LensLines, b: LensLines) -> Bool { a.scheme == b.scheme && a.only == b.only && a.drawing == b.drawing }

  var body: some View {
    Canvas { context, size in
      switch drawing.part.mark {
      case .curve, .hills: curves(context)
      case .steps: steps(context)
      case .ribbon: ribbon(context)
      case .dots: dots(context)
      default: break
      }
      ahead(context)
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  private func stroke(_ context: GraphicsContext, _ line: Path, _ ink: Color, _ wide: Double) {
    context.stroke(line, with: .color(ink), style: StrokeStyle(lineWidth: CGFloat(wide), lineCap: .round, lineJoin: .round))
  }
  private func curves(_ context: GraphicsContext) {
    let inks = drawing.part.inks
    if drawing.part.mark == .hills {
      // (the further one’s already under it)
      let n = drawing.isTwo ? 1 : 0, hard: Double? = inks.indices.contains(n) ? inks[n] : nil
      for piece in drawing.lines.indices.contains(n) ? drawing.lines[n] : [] { stroke(context, Path(bent: piece), only != nil && only != n ? FitsInk.ghost : LensInk.of(hard, scheme), 4.5) }
      return
    }
    // (the first is on top)
    for n in drawing.lines.indices.reversed() {
      let hard: Double? = inks.indices.contains(n) ? inks[n] : nil
      let isOut = only != nil && only != n, ink = isOut ? FitsInk.ghost : LensInk.of(hard, scheme), wide = n == 0 ? 5.5 : 5.0
      if n == 0, !isOut, let along = LensInk.along(drawing.part, drawing.room, scheme) {
        for piece in drawing.lines[n] where piece.count > 1 { context.stroke(Path(bent: piece), with: along, style: StrokeStyle(lineWidth: 3.5, lineCap: .round, lineJoin: .round)) }
        continue
      }
      for piece in drawing.lines[n] {
        if piece.count == 1, let one = piece.first { context.fill(Path(ellipseIn: CGRect(x: one.x - 4, y: one.y - 4, width: 8, height: 8)), with: .color(ink)) } else { stroke(context, Path(bent: piece), ink, wide) }
      }
    }
  }
  private func steps(_ context: GraphicsContext) {
    let ink = LensInk.of(drawing.part.inks.first ?? nil, scheme)
    for piece in drawing.lines.first ?? [] { stroke(context, Path(steps: piece), ink, 6) }
  }
  private func ribbon(_ context: GraphicsContext) {
    guard drawing.lines.count == 3 else { return }
    let ink = LensInk.of(drawing.part.inks.first ?? nil, scheme), dark = scheme == .dark, room = drawing.room
    for (low, high) in zip(drawing.lines[0], drawing.lines[1]) {
      guard low.count > 1, low.count == high.count else {
        // (one reading by itself)
        if let a = high.first, let b = low.first { stroke(context, Path { $0.move(to: CGPoint(x: a.x, y: a.y)); $0.addLine(to: CGPoint(x: b.x, y: b.y + 0.1)) }, ink.opacity(0.7), 5) }
        continue
      }
      let shade = Gradient(colors: [ink.opacity(dark ? 0.7 : 0.5), ink.opacity(dark ? 0.5 : 0.38)])
      context.fill(Path(between: high, and: low), with: .linearGradient(shade, startPoint: CGPoint(x: 0, y: room.top), endPoint: CGPoint(x: 0, y: room.foot)))
    }
    // (and the middle of it, as one line)
    for piece in drawing.lines[2] where piece.count > 1 { stroke(context, Path(bent: piece, bend: 0.15), ink, 2.4) }
  }
  private func dots(_ context: GraphicsContext) {
    let ink = LensInk.of(drawing.part.inks.first ?? nil, scheme, lit: 0.2), room = drawing.room
    for stop in drawing.part.stops {
      guard let value = stop.values.first ?? nil else { continue }
      let x = room.x(at: stop.at), y = room.y(value)
      context.fill(Path(ellipseIn: CGRect(x: x - 5, y: y - 5, width: 10, height: 10)), with: .color(ink))
    }
  }
  /// What’s still to come: dots to a ring, or along as it was.
  private func ahead(_ context: GraphicsContext) {
    guard let ahead = drawing.part.ahead else { return }
    let room = drawing.room, isRibbon = drawing.part.mark == .ribbon, lines = drawing.lines.indices.contains(isRibbon ? 2 : 0) ? drawing.lines[isRibbon ? 2 : 0] : []
    guard let from = lines.last?.last else { return }
    let to = CGPoint(x: isRibbon ? room.wide : room.x(at: ahead.at), y: room.y(ahead.value)), ink = isRibbon ? LensInk.of(nil, scheme) : LensInk.of(drawing.part.inks.first ?? nil, scheme)
    var way = Path()
    way.move(to: CGPoint(x: from.x + 12, y: isRibbon ? to.y : from.y))
    way.addLine(to: to)
    context.stroke(way, with: .color(ink.opacity(isRibbon ? 0.8 : 1)), style: StrokeStyle(lineWidth: isRibbon ? 2.6 : 4, lineCap: .round, dash: [0.1, isRibbon ? 8 : 9.5]))
    guard !isRibbon else { return }
    let ring = Path(ellipseIn: CGRect(x: to.x - 7.5, y: to.y - 7.5, width: 15, height: 15))
    context.fill(ring, with: .color(LensInk.page(scheme)))
    context.stroke(ring, with: .color(ink), lineWidth: 4)
  }
}

/// The lens, as wide as what it’s on.
struct LensPane: View, Animatable {
  let room: LensRoom
  let isHeld: Bool
  var place: Double
  var wide: Double
  var animatableData: AnimatablePair<Double, Double> {
    get { AnimatablePair(place, wide) }
    set { (place, wide) = (newValue.first, newValue.second) }
  }

  var body: some View {
    ZStack(alignment: .topLeading) {
      Color.clear
      Color.clear
        .frame(width: CGFloat(wide), height: CGFloat(room.lensTall))
        .lens(CGFloat(min(27, wide / 2)), held: isHeld)
        .position(x: CGFloat(room.x(place: place)), y: CGFloat(room.lensTop + room.lensTall / 2))
    }
    .allowsHitTesting(false)
  }
}

/// A dot on each line where the lens is, which rides its bends, and the one of a scatter that’s picked.
struct LensDots: View, Animatable {
  let drawing: LensDrawing
  let near: Int
  let only: Int?
  let scheme: ColorScheme
  var place: Double
  var animatableData: Double {
    get { place }
    set { place = newValue }
  }

  private struct One: Identifiable {
    let id: Int
    let x: Double
    let y: Double
    let ink: Color
    let size: CGFloat
  }
  private var all: [One] {
    let part = drawing.part, room = drawing.room
    guard part.stops.indices.contains(near) else { return [] }
    let stop = part.stops[near]
    switch part.mark {
    case .curve, .hills:
      return drawing.lines.indices.compactMap { n in
        guard only == nil || only == n, n == 0 || drawing.isTwo, let y = height(n) else { return nil }
        let hard: Double? = part.inks.indices.contains(n) ? part.inks[n] : nil
        // (where the line changes colour, what’s on it is the colour it is there)
        let its: Double? = part.mark == .curve && n == 0 ? stop.ink ?? hard : hard
        return One(id: n, x: place, y: y, ink: LensInk.of(its, scheme), size: part.mark == .hills ? 16 : n == 0 ? 15 : 12)
      }
    case .ribbon:
      guard let y = height(2) else { return [] }
      return [One(id: 0, x: place, y: y, ink: LensInk.of(part.inks.first ?? nil, scheme), size: 14)]
    case .steps:
      guard let value = stop.values.first ?? nil else { return [] }
      return [One(id: 0, x: room.whole(place), y: room.y(value), ink: LensInk.of(part.inks.first ?? nil, scheme), size: 16)]
    case .dots:
      guard let value = stop.values.first ?? nil else { return [] }
      return [One(id: 0, x: room.x(at: stop.at), y: room.y(value), ink: LensInk.of(part.inks.first ?? nil, scheme), size: 18)]
    default: return []
    }
  }
  private func height(_ n: Int) -> Double? { drawing.height(n, at: place) }

  var body: some View {
    ZStack(alignment: .topLeading) {
      Color.clear
      ForEach(all) { one in
        Circle().fill(one.ink).frame(width: one.size, height: one.size).padding(3).background(LensInk.page(scheme), in: Circle()).position(x: CGFloat(one.x), y: CGFloat(one.y))
      }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}
