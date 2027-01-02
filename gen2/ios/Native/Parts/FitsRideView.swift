import Observation
import SwiftUI

/// Where a finger is along the ride. Only what goes with it reads `part`; the words are by `stop`, which changes far less.
@MainActor @Observable final class FitsAlong {
  /// 0 to 1. Nil: it’s about all of it.
  private(set) var part: Double?
  private(set) var stop: Int?
  var isHeld = false

  func goes(_ to: Double, _ stops: [FitsRide.Stop], count: Int) {
    let to = RoomsSums.within(to), next = FitsLines.stop(stops, near: to, count: count)
    guard next != nil else { return }
    part = to
    if stop != next { stop = next }
  }
  func ends() {
    if part != nil { part = nil }
    if stop != nil { stop = nil }
  }
}

/// Ride: the last one as a ribbon with its hills under it, a finger along which goes round it, beside their best; and how it felt.
struct FitsRideView: View {
  let page: FitsPiece<FitsRide>
  @State private var along = FitsAlong()
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ page: FitsPiece<FitsRide>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      let stops = got.way == nil ? [] : got.stops ?? [], stop = along.stop.flatMap { stops.indices.contains($0) ? stops[$0] : nil }
      if let way = got.way { FitsRibbon(way: way, top: got.top, stops: stops, along: along).padding(.top, -8).padding(.bottom, -14).fitsDraws(.ride) }
      if got.way == nil, let bits = got.bits { PlanShape(pieces: bits, gap: 3, round: 8, inks: { FitsInk.zone($0) }).frame(height: 92).padding(.horizontal, FitsRoom.side) }
      words(got, stop, stops)
      FitsUnder(page.now)
      if let way = got.way { FitsHills(got: got, way: way, stops: stops, along: along).padding(.vertical, -6).fitsDraws(.ride) }
      if let figures = stop?.figures ?? got.figures, !figures.isEmpty { FitsFigs(figures).transition(.opacity) }
      // (each ride’s is its own: a finger that’s on it as another comes in isn’t on that one’s)
      if let felt = got.felt { FitsFelt(felt).id(felt.id) }
    }
    .animation(still ? nil : Animation.small, value: along.stop == nil)
    .onChange(of: shows) { _, now in if !now { along.ends() } }
    .onChange(of: page) { was, now in if was.got?.href != now.got?.href { along.ends() } }
    .onAppear {
      guard FitsHand.isHeldForItsPicture, let got = page.got, let way = got.way, let stops = got.stops else { return }
      // (on the long climb)
      let climb = stops.filter { $0.part == 1 }
      if let its = climb.isEmpty ? nil : climb[climb.count / 2] { along.goes(Double(its.at) / Double(max(1, way.x.count - 1)), stops, count: way.x.count) }
    }
  }

  /// What’s said of it, or of where the finger is. Pressed, it opens the ride; or goes back to all of it.
  private func words(_ got: FitsRide, _ stop: FitsRide.Stop?, _ stops: [FitsRide.Stop]) -> some View {
    Button {
      if along.stop == nil { native.open(got.href) } else { withAnimation(still ? nil : Animation.small) { along.ends() } }
    } label: {
      ZStack(alignment: .topLeading) {
        FitsSay(title: got.title, text: got.text).opacity(stop == nil ? 1 : 0).accessibilityHidden(true, isEnabled: stop != nil)
        if let stop, let title = got.titles.flatMap({ $0.indices.contains(stop.part) ? $0[stop.part] : nil }) { FitsSay(title: title, text: stop.text) }
        // (as much room as the longest takes, so that the hills don’t move from under a finger)
        if let title = got.titles?.max(by: { $0.count < $1.count }), let text = stops.map(\.text).max(by: { $0.count < $1.count }) { FitsSay(title: title, text: text).hidden() }
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.99))
    .grows(got.href)
    .accessibilityAddTraits(.isHeader)
    .accessibilityHint(stop == nil ? "Opens the ride" : "Goes back to all of it")
  }
}

// MARK: - The ribbon

private struct FitsRibbon: View {
  let way: FitsRide.Way
  let top: FitsRide.Top?
  let stops: [FitsRide.Stop]
  let along: FitsAlong
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.colorScheme) private var scheme
  @Environment(\.fitsDrawn) private var isDrawn

  var body: some View {
    let wide = min(Double(Room.widest), hand?.wide ?? 390), all = FitsLines.ribbonRoom
    let scale = min(1, wide / all.wide, FitsSums.tall(all.tall, room: hand?.tall ?? 700, isLow: high == .compact) / all.tall), tall = all.tall * scale
    let fine = FitsLines.smooth(way), ribbon = FitsLines.ribbon(fine.way, wide: wide, tall: tall)
    ZStack(alignment: .topLeading) {
      FitsRibbonDrawn(way: way, scale: scale, scheme: scheme)
        .equatable()
        .mask(alignment: .leading) { Rectangle().frame(width: isDrawn ? CGFloat(wide) : 0) }
      FitsRibbonDots(way: way, top: top, stops: stops, along: along, road: ribbon.road, times: fine.times, scale: scale).opacity(isDrawn ? 1 : 0)
    }
    .frame(width: CGFloat(wide), height: CGFloat(tall))
    .padding(.horizontal, -Room.side)
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(["The way it went", top?.text].compactMap { $0 }.joined(separator: ". "))
    .accessibilityAddTraits(.isImage)
  }
}

/// A soft glow under it, its walls from the furthest to the nearest, and the road along the top of them. It’s one picture, and never drawn again for a finger.
private struct FitsRibbonDrawn: View, Equatable {
  let way: FitsRide.Way
  let scale: Double
  let scheme: ColorScheme

  var body: some View {
    let way = way, scale = CGFloat(scale), isDark = scheme == .dark
    Canvas { context, size in
      let fine = FitsLines.smooth(way).way, its = FitsLines.ribbon(fine, wide: Double(size.width), tall: Double(size.height))
      guard its.ground.count > 1 else { return }
      func at(_ spot: FitsSums.Spot, _ x: CGFloat = 0, _ y: CGFloat = 0) -> CGPoint { CGPoint(x: CGFloat(spot.x) + x, y: CGFloat(spot.y) + y) }
      func line(_ a: CGPoint, _ b: CGPoint) -> Path {
        var path = Path()
        path.move(to: a)
        path.addLine(to: b)
        return path
      }
      let inks = fine.x.indices.map { FitsRideInk.of(fine.hard?[$0], isDark) }, ground = FitsRideInk.ground(isDark)
      context.drawLayer { glow in
        glow.addFilter(.blur(radius: (isDark ? 8.7 : 10) * scale))
        for n in stride(from: 0, to: its.ground.count - 1, by: 2) {
          let to = min(its.ground.count - 1, n + 2)
          glow.stroke(line(at(its.ground[n], 0, 3), at(its.ground[to], 0, 3)), with: .color(FitsRideInk.colour(inks[n]).opacity(isDark ? 0.26 : 0.2)), lineWidth: 9 * scale)
        }
      }
      for n in its.order {
        let a = its.ground[n], b = its.ground[n + 1], c = its.road[n], d = its.road[n + 1]
        // (each a hair wider than it is, so that there’s no line between two)
        let over: CGFloat = b.x >= a.x ? 0.5 : -0.5
        var wall = Path()
        wall.addLines([at(c, -over), at(d, over), at(b, over), at(a, -over)])
        wall.closeSubpath()
        let high = FitsRideInk.colour(FitsScale.mix(ground, inks[n], isDark ? 0.5 : 0.46)), low = FitsRideInk.colour(FitsScale.mix(ground, inks[n], isDark ? 0.02 : 0.03))
        let from = CGPoint(x: 0, y: min(c.y, d.y)), to = CGPoint(x: 0, y: max(a.y, b.y))
        context.fill(wall, with: .linearGradient(Gradient(colors: [high, low]), startPoint: from, endPoint: to))
        context.stroke(line(at(c), at(d)), with: .color(FitsRideInk.colour(inks[n])), style: StrokeStyle(lineWidth: 6 * scale * CGFloat(its.near[n]), lineCap: .round))
      }
    }
  }
}

private enum FitsRideInk {
  /// What the page is on, as figures: a wall fades into it, and hides what’s behind it. (`Room.ground`)
  static func ground(_ isDark: Bool) -> FitsScale.Ink { isDark ? FitsScale.Ink(0x000000) : FitsScale.Ink(red: 0.953, green: 0.953, blue: 0.969) }
  /// How hard it was there. Nobody knows: the grey of what isn’t known, with nothing seen through it, as the pieces of it lie over one another.
  static func of(_ hard: Double?, _ isDark: Bool) -> FitsScale.Ink {
    if let hard { return FitsScale.ink(hard, dark: isDark) }
    let plain = FitsScale.plain(dark: isDark)
    return FitsScale.mix(ground(isDark), FitsScale.Ink(red: plain.red, green: plain.green, blue: plain.blue), plain.clear)
  }
  static func colour(_ ink: FitsScale.Ink) -> Color { Color(red: ink.red, green: ink.green, blue: ink.blue) }
}

/// What’s on it: where it’s highest; or, with a finger along the hills, where they were, where they were on their best at the same moment, and how far ahead that is.
private struct FitsRibbonDots: View {
  let way: FitsRide.Way
  let top: FitsRide.Top?
  let stops: [FitsRide.Stop]
  let along: FitsAlong
  let road: [FitsSums.Spot]
  let times: Int
  let scale: Double
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    ZStack(alignment: .topLeading) {
      Color.clear
      if let part = along.part, let n = along.stop, stops.indices.contains(n) {
        let its = stops[n], at = part * Double(way.x.count - 1)
        if let them = its.them, let spot = spot(at + them - Double(its.at)) { dot(16, scheme == .dark ? Glow.hex(0x8b90a6) : Glow.hex(0x9a9db0)).opacity(0.9).position(spot) }
        if let spot = spot(at) {
          dot(22, ink(at)).position(spot)
          if let gap = its.gap { FitsTag(at: spot, by: CGPoint(x: -30, y: -41)) { label(gap) } }
        }
      } else if let top, let spot = spot(Double(top.at)) {
        dot(18, ink(Double(top.at))).position(spot)
        // (beside it: 18 from its middle, and half of itself)
        FitsTag(at: spot, by: CGPoint(x: 18, y: -10), isBeside: true) { label(top.text) }
      }
    }
    .allowsHitTesting(false)
  }

  private func spot(_ at: Double) -> CGPoint? { FitsLines.spot(road, at: at * Double(times)).map { CGPoint(x: $0.x, y: $0.y) } }
  private func ink(_ at: Double) -> Color { FitsRideInk.colour(FitsRideInk.of(way.hard.flatMap { FitsLines.part($0, at) }, scheme == .dark)) }
  private func dot(_ size: CGFloat, _ ink: Color) -> some View {
    Circle().fill(Color.white).overlay { Circle().strokeBorder(ink, lineWidth: 4) }.frame(width: size, height: size).background { Circle().fill(Color.black.opacity(0.28)).blur(radius: 3).offset(y: 2) }
  }
  private func label(_ text: String) -> some View {
    Text(text)
      .font(.subheadline.weight(.semibold))
      .monospacedDigit()
      .foregroundStyle(Ink.main)
      .lineLimit(1)
      .fixedSize()
      .padding(.horizontal, 13)
      .frame(minHeight: 34)
      .background(Room.paper, in: Capsule())
      .overlay { Capsule().strokeBorder(Ink.line, lineWidth: 0.8) }
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }
}

/// A label by something on a picture, so far from it, and on its other side where there’s no room on that one (`FitsLines.tag`).
private struct FitsTag: Layout {
  let at: CGPoint
  let by: CGPoint
  /// `by` is to its nearest end, and not to its middle.
  var isBeside = false

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { proposal.replacingUnspecifiedDimensions() }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for view in subviews {
      let size = view.sizeThatFits(.unspecified), wide = Double(size.width), tall = Double(size.height), far = Double(by.x) + (isBeside ? wide / 2 : 0)
      let spot = FitsLines.tag(at: FitsSums.Spot(Double(at.x), Double(at.y)), by: FitsSums.Spot(far, Double(by.y)), wide: wide, tall: tall, room: (wide: Double(bounds.width), tall: Double(bounds.height)))
      view.place(at: CGPoint(x: bounds.minX + CGFloat(spot.x), y: bounds.minY + CGFloat(spot.y)), anchor: .center, proposal: .unspecified)
    }
  }
}

// MARK: - The hills

/// How high it was all the way along, in the same colours. A finger along it goes round the ribbon, and stays where it’s let go.
private struct FitsHills: View {
  let got: FitsRide
  let way: FitsRide.Way
  let stops: [FitsRide.Stop]
  let along: FitsAlong
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.accessibilityReduceMotion) private var still

  private static let tall: CGFloat = 58, over: CGFloat = 12

  var body: some View {
    let hills = VStack(spacing: -6) {
      GeometryReader { room in laid(room.size.width) }.frame(height: Self.tall + Self.over * 2)
      if let ends = got.ends {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
          Text(ends.a)
          Spacer(minLength: 0)
          Text(ends.b)
        }
        .font(.footnote.weight(.semibold))
        .monospacedDigit()
        .foregroundStyle(Ink.soft)
        .accessibilityHidden(true)
      }
    }
    .padding(.horizontal, FitsRoom.side)
    .sensoryFeedback(.selection, trigger: along.stop) { _, _ in along.isHeld }
    if stops.isEmpty { hills.accessibilityHidden(true) } else {
      hills
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Along the way")
        .accessibilityValue(along.stop.flatMap { stops.indices.contains($0) ? stops[$0].says : nil } ?? "All of it")
        .accessibilityAdjustableAction { way in
          switch way {
          case .increment: step(true)
          case .decrement: step(false)
          @unknown default: break
          }
        }
        .accessibilityAction(named: "Open the ride") { native.open(got.href) }
    }
  }

  @ViewBuilder private func laid(_ wide: CGFloat) -> some View {
    let its = ZStack(alignment: .topLeading) {
      // (the glass is under the hills, which stay sharp, and its edge goes over them)
      FitsHillsGlass(along: along, wide: wide, tall: Self.tall + Self.over * 2, isEdge: false)
      FitsHillsDrawn(way: way, scheme: scheme)
        .equatable()
        .clipShape(RoundedRectangle(cornerRadius: 9, style: .continuous))
        .mask(alignment: .leading) { Rectangle().frame(width: isDrawn ? wide : 0) }
        .frame(height: Self.tall)
        .offset(y: Self.over)
      FitsHillsGlass(along: along, wide: wide, tall: Self.tall + Self.over * 2, isEdge: true)
    }
    .contentShape(Rectangle())
    if stops.isEmpty { its } else {
      its
        .modifier(Slid { x in
          along.isHeld = x != nil
          if let x { goes(x, wide) }
        })
        .onTapGesture(coordinateSpace: .local) { spot in goes(spot.x, wide) }
        .fitsKeeps("ride:hills")
    }
  }

  private func goes(_ x: CGFloat, _ wide: CGFloat) { along.goes(Double(x / max(1, wide)), stops, count: way.x.count) }
  private func step(_ on: Bool) {
    let next = along.stop.map { FitsLines.step(from: $0, on: on, count: stops.count) } ?? (on ? 0 : stops.count - 1)
    along.goes(Double(stops[next].at) / Double(max(1, way.x.count - 1)), stops, count: way.x.count)
  }
}

private struct FitsHillsGlass: View {
  let along: FitsAlong
  let wide: CGFloat
  let tall: CGFloat
  let isEdge: Bool
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    if let part = along.part {
      its
        .frame(width: 30, height: tall)
        .offset(x: min(max(0, wide * CGFloat(part) - 15), wide - 30))
        .allowsHitTesting(false)
        .transition(.opacity)
    }
  }
  @ViewBuilder private var its: some View {
    let shape = RoundedRectangle(cornerRadius: 15, style: .continuous)
    if isEdge {
      if contrast == .increased { shape.strokeBorder(Ink.main, lineWidth: 2) } else { shape.strokeBorder(Color.white.opacity(0.7), lineWidth: 1.2) }
    } else { Color.clear.lens(15, held: along.isHeld || FitsHand.isHeldForItsPicture) }
  }
}

private struct FitsHillsDrawn: View, Equatable {
  let way: FitsRide.Way
  let scheme: ColorScheme

  var body: some View {
    let way = way, isDark = scheme == .dark
    Canvas { context, size in
      let last = way.x.count - 1
      guard last > 0 else { return }
      func top(_ n: Int) -> CGFloat { size.height - CGFloat(FitsLines.hill(way.up?[n], tall: Double(size.height))) }
      for n in 0..<last {
        let a = size.width * CGFloat(n) / CGFloat(last), b = size.width * CGFloat(n + 1) / CGFloat(last) + 0.5
        var piece = Path()
        piece.addLines([CGPoint(x: a, y: size.height), CGPoint(x: a, y: top(n)), CGPoint(x: b, y: top(n + 1)), CGPoint(x: b, y: size.height)])
        piece.closeSubpath()
        context.fill(piece, with: .color(FitsRideInk.colour(FitsRideInk.of(way.hard?[n], isDark))))
      }
    }
  }
}
