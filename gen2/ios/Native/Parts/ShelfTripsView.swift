import SwiftUI

/// The next trip: how long until it, and all that’s booked down the page along one line; then what’s packed, and the others.
struct ShelfTripsView: View {
  private let page: ShelfPiece<ShelfTrips>
  @Environment(Native.self) private var native

  /// `pages` isn’t read: a small picture beside another trip would be of this one, and say what isn’t known of that.
  init(_ page: ShelfPiece<ShelfTrips>, pages: ShelfPages) {
    self.page = page
  }

  var body: some View {
    ShelfLaid(page, hasRows: page.got.map { $0.pack != nil || !$0.rows.isEmpty } ?? false) {
      ShelfTripGhost()
    } inside: { got in
      VStack(alignment: .leading, spacing: 0) {
        head(got)
        if !got.stops.isEmpty { ShelfTripLine(trip: got, opens: { native.open(got.href) }).padding(.top, 16) }
      }
      // (it opens out of all of itself: how long until it, and its line)
      .grows(got.href, corner: 22)
      rows(got).padding(.top, got.now == nil ? 8 : 4)
    }
    .shelfDraws(.trips)
  }

  private func head(_ got: ShelfTrips) -> some View {
    Button { native.open(got.href) } label: {
      // (once they’re away what it is stands a little further from its dates, as it’s drawn)
      VStack(alignment: .leading, spacing: got.value == nil ? 6 : got.now == nil ? 4 : 12) {
        if let value = got.value { ShelfBig(value: value, unit: got.unit) } else { ShelfName(title: got.name).padding(.horizontal, FitsRoom.side) }
        if let text = got.text {
          Text(text).font(.body).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true).padding(.horizontal, FitsRoom.side)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.99))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([got.title, got.text].compactMap { $0 }.joined(separator: ", "))
    .accessibilityHint("Opens \(got.name)")
    .accessibilityAddTraits([.isHeader, .isButton])
  }

  private func rows(_ got: ShelfTrips) -> some View {
    VStack(spacing: 0) {
      if let pack = got.pack {
        ShelfRow("Packing", text: pack.says, says: "Packing, \(pack.says)", does: { native.open(pack.href) }) { ShelfArc(done: pack.done, of: pack.of) } end: { ShelfArrow() }
      }
      ForEach(Array(got.rows.enumerated()), id: \.element.id) { n, its in
        if n > 0 || got.pack != nil { ShelfRule() }
        ShelfRow(its.title, text: its.text, says: "\(its.title), \(its.text)", does: { native.open(its.href) }) { ShelfTripMark() } end: { ShelfArrow() }
          .grows(its.href, corner: 16)
      }
    }
  }
}

// MARK: - The line

/// What’s booked, by the hours it’s booked for: the line goes straight down while they stay in one place, and across only when they travel. It isn’t a map, as InFlite doesn’t know the road. The words are beside it, and
/// where they’re large each stop’s as far from the next as its words want.
private struct ShelfTripLine: View {
  let trip: ShelfTrips
  let opens: () -> Void
  /// How tall each one’s words are, by its place.
  @State private var tall: [Int: CGFloat] = [:]
  @State private var moreTall: CGFloat = 19
  /// How tall a line of each is: they grow as the words do.
  @ScaledMetric(relativeTo: .body) private var name: CGFloat = 22
  @ScaledMetric(relativeTo: .footnote) private var day: CGFloat = 18
  @ScaledMetric(relativeTo: .footnote) private var daySize: CGFloat = 14
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.colorScheme) private var scheme
  @Environment(\.fitsDrawn) private var isDrawn

  private var way: ShelfLines.Way {
    let stops = trip.stops, days = stops.map { $0.day != nil }
    let least = ShelfRings.least(stops.indices.map { Double(tall[$0] ?? 0) }, days: days, day: Double(day), more: trip.more == nil ? nil : Double(moreTall))
    return ShelfLines.way(sides: stops.map(\.side), gaps: stops.map(\.gap), end: trip.end, top: ShelfRings.top(name: Double(name), day: Double(day), isDay: days.first == true), least: least)
  }

  var body: some View {
    let way = way, isLarge = type.isAccessibilitySize, right: Double = isLarge ? 40 : 76, words: CGFloat = isLarge ? 60 : 104
    let last = way.stops.count - 1, foot = max(way.foot + 14, (way.stops.last ?? 0) - Double(name) / 2 + Double(tall[last] ?? 0))
    ZStack(alignment: .topLeading) {
      ShelfTripRoad(way: way, now: trip.now.flatMap { way.now(after: $0.after, part: $0.part) }, right: right, scheme: scheme, drawn: isDrawn ? 1 : 0)
        .frame(width: CGFloat(right) + 24, height: CGFloat(foot))
        .accessibilityHidden(true)
      ForEach(Array(trip.stops.enumerated()), id: \.element.id) { n, stop in
        if way.stops.indices.contains(n) { said(stop, n, top: CGFloat(way.stops[n]) - name / 2).padding(.leading, words) }
      }
      if let more = trip.more, way.stops.count > 3 {
        Text(more)
          .font(.subheadline)
          .foregroundStyle(Ink.soft)
          .fixedSize(horizontal: false, vertical: true)
          .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { moreTall = $0 }
          .padding(.leading, words)
          .offset(y: CGFloat(way.stops[3]) - name / 2 + (tall[3] ?? 40) + 4)
          .accessibilitySortPriority(-3.5)
      }
    }
    .frame(maxWidth: .infinity, minHeight: CGFloat(foot), maxHeight: CGFloat(foot), alignment: .topLeading)
    .padding(.horizontal, FitsRoom.side)
    .contentShape(Rectangle())
    .onTapGesture { opens() }
    // (read from the top down, by itself)
    .accessibilityElement(children: .contain)
  }

  private func said(_ stop: ShelfTrips.Stop, _ n: Int, top: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(stop.title).font(.body.weight(.semibold)).tracking(-0.3).foregroundStyle(Ink.main)
      if let text = stop.text { Text(text).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall[n] = $0 }
    .frame(maxWidth: .infinity, minHeight: Look.tap, alignment: .topLeading)
    .overlay(alignment: .topLeading) {
      // (its day stands over it, and takes no room of its own)
      if let its = stop.day { Text(its).font(.system(size: daySize, weight: .semibold)).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.6).frame(height: day).offset(y: -day - 5) }
    }
    .offset(y: top)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([stop.day, stop.title, stop.text].compactMap { $0 }.joined(separator: ", "))
    .accessibilityAddTraits(.isButton)
    .accessibilityAction { opens() }
    .accessibilitySortPriority(-Double(n))
  }
}

/// The line itself, 8 wide, blue to gold from where it begins to where it ends, with a ring at each stop. While they’re away what’s still to come is faint, and there’s a dot where they are.
private struct ShelfTripRoad: View, Animatable {
  let way: ShelfLines.Way
  /// How far down they’ve come. Nil: it hasn’t begun.
  let now: Double?
  let right: Double
  let scheme: ColorScheme
  /// How much of it’s been drawn, from the top.
  var drawn: Double
  var animatableData: Double {
    get { drawn }
    set { drawn = newValue }
  }

  var body: some View {
    let its = self
    Canvas { context, size in
      let line = its.line()
      guard let now = its.now else {
        var paint = context
        paint.clip(to: its.above(Double(size.height) * its.drawn, size))
        its.stroke(line, paint)
        for y in its.rings { its.ring(y, paint) }
        return
      }
      // What’s to come, and over it as far as they’ve come
      let far = its.way.top + (now - its.way.top) * its.drawn
      var pale = context
      pale.opacity = 0.28
      its.stroke(line, pale)
      pale.opacity = 0.4
      for y in its.rings where y > far { its.ring(y, pale) }
      var done = context
      done.clip(to: its.above(far, size))
      its.stroke(line, done)
      for y in its.rings where y <= far { its.ring(y, context) }
      let at = its.spot(far)
      its.dot(at, 10, its.ink(far), context)
      its.dot(at, 4, Room.ground, context)
    }
  }

  static let left = 12.0
  private func x(_ side: Double) -> Double { Self.left + (right - Self.left) * side }
  private func spot(_ y: Double) -> CGPoint { CGPoint(x: x(way.side(at: y)), y: y) }
  private func ink(_ y: Double) -> Color { FitsInk.of(way.foot > way.top ? RoomsSums.within((y - way.top) / (way.foot - way.top)) : 0, scheme) }
  /// Where the rings are: the stops, and where it ends if that’s past the last of them.
  private var rings: [Double] { way.stops + ((way.stops.last ?? 0) < way.foot ? [way.foot] : []) }
  private func above(_ y: Double, _ size: CGSize) -> Path { Path(CGRect(x: 0, y: 0, width: size.width, height: CGFloat(max(0, y)))) }

  private func line() -> Path { Path(trip: way, x: { x($0) }) }
  private func stroke(_ line: Path, _ context: GraphicsContext) {
    let stops: [Gradient.Stop] = [0, 0.33, 0.6, 0.8, 1].map { Gradient.Stop(color: FitsInk.of($0, scheme), location: CGFloat($0)) }
    let ink = GraphicsContext.Shading.linearGradient(Gradient(stops: stops), startPoint: CGPoint(x: 0, y: way.top), endPoint: CGPoint(x: 0, y: way.foot))
    context.stroke(line, with: ink, style: StrokeStyle(lineWidth: 8, lineCap: .round, lineJoin: .round))
  }
  private func ring(_ y: Double, _ context: GraphicsContext) {
    let at = spot(y)
    dot(at, 6, Room.ground, context)
    context.stroke(Path(ellipseIn: CGRect(x: at.x - 6, y: at.y - 6, width: 12, height: 12)), with: .color(ink(y)), lineWidth: 3.6)
  }
  private func dot(_ at: CGPoint, _ round: CGFloat, _ ink: Color, _ context: GraphicsContext) {
    context.fill(Path(ellipseIn: CGRect(x: at.x - round, y: at.y - round, width: round * 2, height: round * 2)), with: .color(ink))
  }
}

private extension Path {
  /// A trip from turn to turn: straight while they stay, and bending as `ShelfLines.Way` has it when they go across.
  init(trip way: ShelfLines.Way, x: (Double) -> Double) {
    self.init()
    for (n, turn) in way.turns.enumerated() {
      let to = CGPoint(x: x(turn.x), y: turn.y)
      guard n > 0 else {
        move(to: to)
        continue
      }
      let was = way.turns[n - 1], from = CGPoint(x: x(was.x), y: was.y), handle = CGFloat((turn.y - was.y) * ShelfLines.Way.bend)
      if was.x == turn.x { addLine(to: to) } else { addCurve(to: to, control1: CGPoint(x: from.x, y: from.y + handle), control2: CGPoint(x: to.x, y: to.y - handle)) }
    }
  }
}

// MARK: - Grey

/// A trip in grey: there and back, 300 tall.
private struct ShelfTripGhost: View {
  var body: some View {
    let way = ShelfLines.way(sides: [0, 1, 1], gaps: [72, 168, 46], end: 0, top: 7)
    Canvas { context, _ in
      context.stroke(Path(trip: way, x: { 12 + 64 * $0 }), with: .color(FitsInk.ghost), style: StrokeStyle(lineWidth: 8, lineCap: .round, lineJoin: .round))
    }
    .frame(width: 100, height: 300)
    .padding(.horizontal, FitsRoom.side)
  }
}

/// Beside another trip: a plain line with a ring at each end, as nothing’s known here of how that one goes.
private struct ShelfTripMark: View {
  var body: some View {
    Canvas { context, size in
      let x = size.width / 2
      var line = Path()
      // (from ring to ring, and not under them: the grey can be seen through)
      line.move(to: CGPoint(x: x, y: 13.3))
      line.addLine(to: CGPoint(x: x, y: 30.7))
      context.stroke(line, with: .color(FitsInk.ghost), lineWidth: 5)
      for y in [CGFloat(8.6), CGFloat(35.4)] {
        context.stroke(Path(ellipseIn: CGRect(x: x - 3.4, y: y - 3.4, width: 6.8, height: 6.8)), with: .color(FitsInk.ghost), lineWidth: 2.6)
      }
    }
    .frame(width: 44, height: 44)
    .accessibilityHidden(true)
  }
}
