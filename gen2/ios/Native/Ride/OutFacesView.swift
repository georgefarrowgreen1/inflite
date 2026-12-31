import SwiftUI

/// Under the map: the hills, and what’s read in passing. Before it starts, what they’re about to do.
struct OutPanel: View {
  let ride: OutPart
  /// Room for the buttons.
  let foot: CGFloat
  /// Down the left of a phone that’s on its side, with the map beside it.
  var isSide = false
  @Environment(Native.self) private var native
  @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1

  var body: some View {
    if isSide { left } else { under }
  }

  /// The hills give way first, and then it scrolls.
  private var left: some View {
    ViewThatFits(in: .vertical) {
      half(hills: true)
      half(hills: false)
      ScrollView { half(hills: false) }.scrollIndicators(.hidden)
    }
    .padding(.top, 56)
    .padding(.bottom, foot)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
    .background(OutInk.panel.ignoresSafeArea(edges: [.leading, .vertical]))
  }
  private func half(hills: Bool) -> some View {
    VStack(spacing: 0) {
      if hills, let all = ride.hills { OutRidgeView(ridge: OutRidge(all), tall: 40, word: ride.state == .on ? all.top?.text : nil).ignoresSafeArea(edges: .leading) }
      VStack(alignment: .leading, spacing: 10) { if ride.state == .ready { before } else { during } }
        .padding(.horizontal, 20)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  private var under: some View {
    VStack(spacing: 0) {
      OutRidgeView(ridge: ride.hills.flatMap { OutRidge($0) }, tall: ride.hills == nil ? 0 : 84, word: ride.state == .on ? ride.hills?.top?.text : nil)
      VStack(alignment: .leading, spacing: 14) { if ride.state == .ready { before } else { during } }
        .padding(.horizontal, 22)
        .frame(maxWidth: Room.widest, alignment: .leading)
        .frame(maxWidth: .infinity)
        .padding(.bottom, foot)
        .background(OutInk.panel.ignoresSafeArea(edges: .bottom))
    }
  }

  @ViewBuilder private var during: some View {
    HStack(alignment: .lastTextBaseline, spacing: 8) {
      if let main = ride.main {
        HStack(alignment: .lastTextBaseline, spacing: 7) {
          // (whole on the narrowest phone too, beside the other two)
          OutNumber(value: main.value, size: isSide ? min(66, 58 * scale) : min(96, 84 * scale), least: 0.35)
          Text(main.unit).font(.body).foregroundStyle(Ink.soft).lineLimit(1)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(main.said)
      }
      Spacer(minLength: 4)
      if let side = ride.side, !side.isEmpty {
        VStack(alignment: .trailing, spacing: 2) {
          ForEach(side) { fig in
            HStack(spacing: 7) {
              Glyph(fig.tone == .heart ? "heart" : "bolt", size: 18)
              OutNumber(value: fig.value, size: isSide ? min(29, 25 * scale) : min(36, 31 * scale))
            }
            .foregroundStyle(OutInk.of(fig.tone))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(fig.said)
          }
        }
        .fixedSize()
        .alignmentGuide(.lastTextBaseline) { $0[.bottom] - 6 }
      }
    }
    if let cells = ride.cells, !cells.isEmpty { OutCells(cells: cells) }
    if let detail = ride.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
  }

  @ViewBuilder private var before: some View {
    if let route = ride.route {
      Button { native.press(route.press) } label: {
        VStack(alignment: .leading, spacing: 10) {
          HStack {
            Text(route.title).font(.title.weight(.bold)).tracking(-0.5).lineLimit(2).multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            Glyph("next", size: 18).foregroundStyle(Ink.soft)
          }
          if let cells = route.cells, !cells.isEmpty { OutCells(cells: cells) }
          if let detail = route.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft).multilineTextAlignment(.leading) }
        }
        .foregroundStyle(Ink.main)
        .contentShape(Rectangle())
      }
      .buttonStyle(Pressing(small: 0.985))
      .accessibilityHint("Choose a route")
    }
    if let plan = ride.plan {
      if ride.route != nil { Rectangle().fill(Ink.line).frame(height: 1) }
      Button { native.press(plan.press) } label: {
        HStack(spacing: 14) {
          VStack(alignment: .leading, spacing: 2) {
            Text(plan.title).font(.body.weight(.semibold)).foregroundStyle(Ink.main).lineLimit(2)
            Text(plan.detail).font(.footnote).foregroundStyle(Ink.soft).lineLimit(2)
          }
          .multilineTextAlignment(.leading)
          Spacer(minLength: 0)
          if !plan.bits.isEmpty { OutBits(bits: plan.bits, tall: 28).frame(width: 132) }
          Glyph("next", size: 18).foregroundStyle(Ink.soft)
        }
        .frame(minHeight: 48)
        .contentShape(Rectangle())
      }
      .buttonStyle(Pressing(small: 0.985))
      .accessibilityHint("Choose a session")
    }
    Color.clear.frame(height: 2)
  }
}

/// The road’s in front of these, so they’ve a ground of their own.
private struct OutGround: View {
  var body: some View { LinearGradient(colors: [OutInk.hill, OutInk.panel], startPoint: .top, endPoint: .center).ignoresSafeArea() }
}

/// A climb while they’re on it: how far there is to the top.
struct OutClimb: View {
  let climb: OutPart.Climb
  let foot: CGFloat
  /// Room for the buttons down the right, with the phone on its side. Nought: it’s upright.
  var side: CGFloat = 0
  @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1

  var body: some View {
    if side > 0 { wide } else { upright }
  }

  private func far(_ size: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(alignment: .lastTextBaseline, spacing: 8) {
        OutNumber(value: climb.value, size: size)
        Text(climb.unit).font(.title3.weight(.medium)).lineLimit(1).minimumScaleFactor(0.7)
      }
      Text(climb.detail).font(.body).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
    }
    .accessibilityElement(children: .combine)
  }

  private var wide: some View {
    HStack(spacing: 0) {
      VStack(alignment: .leading, spacing: 12) {
        Spacer(minLength: 0)
        far(min(78, 66 * scale))
        OutCells(cells: climb.cells, size: 29, isPlain: false)
        Spacer(minLength: 0)
      }
      .padding(.horizontal, 20)
      .frame(maxWidth: .infinity, alignment: .leading)
      OutSlope(climb: climb).frame(minHeight: 60, maxHeight: .infinity).frame(maxWidth: .infinity)
    }
    .foregroundStyle(Ink.main)
    .padding(.top, 58)
    .padding(.bottom, foot)
    .padding(.trailing, side)
    .background(OutGround())
  }

  private var upright: some View {
    VStack(alignment: .leading, spacing: 0) {
      far(min(112, 96 * scale)).padding(.horizontal, 22)
      OutSlope(climb: climb).frame(minHeight: 120, maxHeight: .infinity)
      OutCells(cells: climb.cells, size: 35, isPlain: false).padding(.horizontal, 22).padding(.bottom, 14)
    }
    .foregroundStyle(Ink.main)
    .padding(.top, 74)
    .padding(.bottom, foot)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
    .background(OutGround())
  }
}

/// The slope from edge to edge, with them on it.
private struct OutSlope: View {
  let climb: OutPart.Climb

  var body: some View {
    GeometryReader { room in
      let ridge = ridge, size = room.size, tall = max(40, size.height - 84)
      ZStack(alignment: .topLeading) {
        Canvas { context, size in
          guard let ridge else { return }
          let line = OutCurve.through(ridge.places.map { spot($0, size, tall) })
          var hill = line
          hill.addLine(to: CGPoint(x: size.width, y: size.height))
          hill.addLine(to: CGPoint(x: 0, y: size.height))
          hill.closeSubpath()
          context.fill(hill, with: .linearGradient(Gradient(colors: [OutInk.behind.opacity(0.28), OutInk.behind.opacity(0)]), startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
          let ink = GraphicsContext.Shading.linearGradient(Gradient(stops: ridge.places.map { Gradient.Stop(color: $0.isBehind ? OutInk.behind : OutInk.of($0.steep), location: min(1, max(0, $0.x))) }), startPoint: .zero, endPoint: CGPoint(x: size.width, y: 0))
          context.stroke(line, with: ink, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
          let me = spot(ridge.me, size, tall)
          context.fill(Path(ellipseIn: CGRect(x: me.x - 18, y: me.y - 18, width: 36, height: 36)), with: .color(OutInk.me.opacity(0.24)))
          context.fill(Path(ellipseIn: CGRect(x: me.x - 11, y: me.y - 11, width: 22, height: 22)), with: .color(OutInk.rim))
          context.fill(Path(ellipseIn: CGRect(x: me.x - 8, y: me.y - 8, width: 16, height: 16)), with: .color(OutInk.me))
        }
        if let ridge {
          let me = spot(ridge.me, size, tall)
          word(climb.grade, .title3.weight(.bold), OutInk.power, CGPoint(x: me.x - 6, y: me.y - 40), size)
          if let steep = climb.steep, steep.at - climb.along > 0.14, steep.at < 0.84 {
            let there = spot(place(ridge, steep.at), size, tall)
            word(steep.text, .subheadline.weight(.medium), nil, CGPoint(x: there.x - 34, y: there.y - 30), size)
          }
          let end = spot(place(ridge, 1), size, tall)
          word("Top", .subheadline.weight(.medium), nil, CGPoint(x: size.width - 34, y: end.y - 22), size)
        }
      }
    }
    .accessibilityHidden(true)
  }

  private var ridge: OutRidge? { OutRidge(OutPart.Hills(heights: climb.heights, far: climb.long, along: climb.along, shows: climb.long, top: nil), least: 12) }
  private func place(_ ridge: OutRidge, _ x: Double) -> OutRidge.Place { ridge.places.min { abs($0.x - x) < abs($1.x - x) } ?? ridge.me }
  private func spot(_ p: OutRidge.Place, _ size: CGSize, _ tall: CGFloat) -> CGPoint { CGPoint(x: CGFloat(p.x) * size.width, y: CGFloat(56) + CGFloat(1 - p.y) * tall) }
  private func word(_ text: String, _ font: Font, _ ink: Color?, _ at: CGPoint, _ size: CGSize) -> some View {
    Text(text).font(font).foregroundStyle(ink.map { AnyShapeStyle($0) } ?? AnyShapeStyle(Ink.soft)).lineLimit(1).fixedSize()
      .position(x: min(size.width - 30, max(34, at.x)), y: max(12, at.y))
  }
}

/// A part of a session: how long’s left of it, and their power as water between two lines.
struct OutSession: View {
  let session: OutPart.Session
  let foot: CGFloat
  /// Room for the buttons down the right, with the phone on its side. Nought: it’s upright.
  var side: CGFloat = 0
  @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1

  private var isWater: Bool { session.low != nil && session.high != nil }

  var body: some View {
    if side > 0 { wide } else { upright }
  }

  private var wide: some View {
    HStack(spacing: 14) {
      VStack(alignment: .leading, spacing: 10) {
        Spacer(minLength: 0)
        VStack(alignment: .leading, spacing: 0) {
          OutNumber(value: session.left, size: min(72, 62 * scale))
          Text(session.says).font(.headline).fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
        OutCells(cells: session.cells, size: 25)
        OutBits(bits: session.bits, at: session.at, tall: 20)
        Text(session.next).font(.footnote).foregroundStyle(Ink.soft).lineLimit(2)
        Spacer(minLength: 0)
      }
      .padding(.leading, 20)
      .frame(maxWidth: .infinity, alignment: .leading)
      if let low = session.low, let high = session.high {
        OutWater(low: low, high: high, now: session.now)
          .frame(minHeight: 80, maxHeight: .infinity)
          .frame(maxWidth: .infinity)
          .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
      }
    }
    .foregroundStyle(Ink.main)
    .padding(.top, 58)
    .padding(.bottom, foot)
    .padding(.trailing, side)
    .background(OutGround())
  }

  private var upright: some View {
    VStack(spacing: 0) {
      VStack(spacing: 2) {
        OutNumber(value: session.left, size: min(118, 104 * scale))
        Text(session.says).font(.title3.weight(.medium)).multilineTextAlignment(.center)
      }
      .accessibilityElement(children: .combine)
      .padding(.horizontal, 22)
      if let low = session.low, let high = session.high { OutWater(low: low, high: high, now: session.now).frame(minHeight: 130, maxHeight: .infinity) } else { Spacer(minLength: 20) }
      VStack(alignment: .leading, spacing: 12) {
        OutCells(cells: session.cells)
        OutBits(bits: session.bits, at: session.at)
        Text(session.next).font(.footnote).foregroundStyle(Ink.soft)
      }
      .padding(.horizontal, 22)
      .padding(.bottom, 6)
      .foregroundStyle(Ink.main)
      .environment(\.colorScheme, isWater ? .dark : scheme)
    }
    .foregroundStyle(Ink.main)
    .padding(.top, 70)
    .padding(.bottom, foot)
    .frame(maxWidth: .infinity)
    .background(OutGround())
  }
  @Environment(\.colorScheme) private var scheme
}

private struct OutWater: View {
  let low: Double
  let high: Double
  let now: Double?
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows
  @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1

  /// How much of it there is under the lowest it stands: it goes on behind what’s below, to the foot of the page.
  private static let deep: CGFloat = 900

  var body: some View {
    GeometryReader { room in
      let each = min(46, max(20, (room.size.height - 88) / 3.4)), top = each * 0.95, bottom = top + each
      let part = now.map { OutLevel.of($0, low: low, high: high) } ?? -1.7, y = bottom - CGFloat(part) * each, isEnough = now.map { OutLevel.isEnough($0, low: low) } ?? false
      ZStack(alignment: .topLeading) {
        Rectangle().fill(Ink.main.opacity(0.1)).frame(height: each).offset(y: top)
        TimelineView(.animation(minimumInterval: 1 / 24, paused: still || !shows || ProcessInfo.processInfo.isLowPowerModeEnabled)) { time in
          let turn = time.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1000)
          ZStack(alignment: .top) {
            OutWave(level: y - 7, turn: turn * 0.5 + 2, high: 6).fill(isEnough ? Glow.hex(0xffbe7a).opacity(0.34) : Glow.hex(0x86c9f5).opacity(0.34))
            OutWave(level: y, turn: turn * 0.8, high: 4).fill(LinearGradient(stops: Self.stops(isEnough), startPoint: .top, endPoint: .bottom))
            OutWave(level: y, turn: turn * 0.8, high: 4, isEdge: true).stroke(Color.white.opacity(0.92), lineWidth: 2.5)
          }
          .animation(still ? nil : .easeInOut(duration: 0.9), value: y)
        }
        .frame(height: room.size.height + Self.deep)
        edge(high, top, over: true)
        edge(low, bottom, over: false, dry: y > bottom + 4)
        HStack(alignment: .lastTextBaseline, spacing: 8) {
          OutNumber(value: now.map { "\(Int($0.rounded()))" } ?? "–", size: min(84, 74 * scale))
          Text("watts").font(.body)
        }
        .foregroundStyle(Color.white)
        .shadow(color: .black.opacity(0.28), radius: 4)
        .padding(.leading, 22)
        .offset(y: min(y + 4, room.size.height - 80))
        .animation(still ? nil : .easeInOut(duration: 0.9), value: y)
      }
      .animation(.easeInOut(duration: 0.5), value: isEnough)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(now.map { "\(Int($0.rounded())) watts" } ?? "No power yet"). Between \(Int(low)) and \(Int(high)) is right.")
  }

  private static func stops(_ isEnough: Bool) -> [Gradient.Stop] {
    let inks: [UInt32] = isEnough ? [0xb85a14, 0x8a430f, 0x2b1408, 0x140b08] : [0x2a74b4, 0x174b78, 0x0a2440, 0x081525]
    return zip(inks, [0, 0.13, 0.36, 0.6]).map { Gradient.Stop(color: Glow.hex($0), location: $1) }
  }
  private func edge(_ watts: Double, _ y: CGFloat, over: Bool, dry: Bool = false) -> some View {
    ZStack(alignment: .topTrailing) {
      Path { p in
        p.move(to: CGPoint(x: 0, y: y))
        p.addLine(to: CGPoint(x: 4000, y: y))
      }
      .stroke(Color.white.opacity(0.75), style: StrokeStyle(lineWidth: 1.5, dash: [3, 5]))
      .shadow(color: .black.opacity(0.5), radius: 1)
      Text("\(Int(watts.rounded())) W").font(.footnote.weight(.bold)).monospacedDigit().foregroundStyle(over || dry ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Color.white)).shadow(color: over || dry ? .clear : .black.opacity(0.55), radius: 2)
        .padding(.trailing, 14)
        .offset(y: over ? y - 24 : y + 6)
    }
    .frame(maxWidth: .infinity, alignment: .trailing)
    .clipped()
  }
}
private struct OutWave: Shape {
  var level: CGFloat
  let turn: Double
  let high: CGFloat
  var isEdge = false
  var animatableData: CGFloat {
    get { level }
    set { level = newValue }
  }

  func path(in rect: CGRect) -> Path {
    var p = Path()
    for i in 0...40 {
      let x = rect.width * CGFloat(i) / 40, k = Double(i) / 40 * 2 * .pi, y = level + high * CGFloat(sin(k * 1.1 + turn) * 0.6 + sin(k * 2.3 - turn * 0.7) * 0.4)
      if i == 0 { p.move(to: CGPoint(x: x, y: y)) } else { p.addLine(to: CGPoint(x: x, y: y)) }
    }
    if !isEdge {
      p.addLine(to: CGPoint(x: rect.width, y: rect.height))
      p.addLine(to: CGPoint(x: 0, y: rect.height))
      p.closeSubpath()
    }
    return p
  }
}

/// Everything there is, large, on nothing.
struct OutFigures: View {
  let all: OutPart.All
  let foot: CGFloat
  /// Room for the buttons down the right, with the phone on its side. Nought: it’s upright.
  var side: CGFloat = 0
  @Environment(\.colorScheme) private var scheme
  @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1

  var body: some View {
    if side > 0 { wide } else { upright }
  }

  private func main(_ size: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      OutNumber(value: all.main.value, size: size)
      Text(all.detail ?? all.main.unit).font(.body).foregroundStyle(Ink.soft)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(all.detail == nil ? all.main.said : "\(all.main.said). \(all.detail ?? "")")
  }
  @ViewBuilder private func rest(_ size: CGFloat, _ gap: CGFloat) -> some View {
    if !all.pair.isEmpty {
      HStack(alignment: .top, spacing: 16) { ForEach(all.pair) { pair($0, size) } }
      line(gap)
    }
    ForEach(0..<(all.cells.count + 1) / 2, id: \.self) { row in
      if row > 0 { line(gap) }
      HStack(alignment: .top, spacing: 16) { ForEach(all.cells[(row * 2)..<min(all.cells.count, row * 2 + 2)]) { OutCell(fig: $0, size: size) } }
    }
  }

  private var wide: some View {
    HStack(spacing: 24) {
      main(min(110, 94 * scale)).frame(maxWidth: .infinity, alignment: .leading)
      VStack(alignment: .leading, spacing: 0) { rest(31, 7) }.frame(maxWidth: .infinity, alignment: .leading)
    }
    .frame(maxHeight: .infinity)
    .foregroundStyle(Ink.main)
    .padding(.horizontal, 20)
    .padding(.top, 58)
    .padding(.bottom, foot)
    .padding(.trailing, side)
    .background((scheme == .dark ? Color.black : Color.white).ignoresSafeArea())
  }

  private var upright: some View {
    VStack(alignment: .leading, spacing: 0) {
      main(min(150, 132 * scale))
      Spacer(minLength: 10)
      rest(48, 12)
      Spacer(minLength: 4)
    }
    .foregroundStyle(Ink.main)
    .padding(.horizontal, 22)
    .padding(.top, 66)
    .padding(.bottom, foot)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
    .background((scheme == .dark ? Color.black : Color.white).ignoresSafeArea())
  }

  private func line(_ gap: CGFloat) -> some View { Rectangle().fill(Ink.line).frame(height: 1).padding(.vertical, gap) }
  private func pair(_ fig: OutPart.Fig, _ size: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 7) {
      OutCell(fig: fig, size: size, isPlain: false)
      if let zone = fig.zone {
        HStack(spacing: 4) { ForEach(1...5, id: \.self) { Capsule().fill($0 == zone ? OutInk.of(fig.tone) : AnyShapeStyle(Ink.fill)).frame(width: $0 == zone ? 34 : 15, height: 5) } }
          .accessibilityLabel("Zone \(zone) of 5")
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Black but for what matters: locked in a pocket or in the rain, or making a battery last.
struct OutDark: View {
  let ride: OutPart
  @Binding var isLocked: Bool
  @Environment(Native.self) private var native
  @Environment(\.verticalSizeClass) private var tall

  private var cells: [OutPart.Fig] {
    let two = Array((ride.cells ?? []).prefix(2)), third = ride.side?.first ?? ride.cells?.dropFirst(2).first
    return two + (third.map { [$0] } ?? [])
  }
  private var turn: OutPart.Pill? { ride.pill.flatMap { $0.turn != nil && ($0.soon == true || $0.now == true) ? $0 : nil } }

  var body: some View {
    Group { if tall == .compact { wide } else { upright } }
      .foregroundStyle(Color.white)
      .padding(.horizontal, 22)
      .padding(.vertical, 12)
      .frame(maxWidth: Room.widest, maxHeight: .infinity)
      .frame(maxWidth: .infinity)
      .background(Color.black.ignoresSafeArea())
      .contentShape(Rectangle())
      .onTapGesture { if !isLocked { native.press("wake") } }
      .accessibilityAction(named: "Show the rest") { if !isLocked { native.press("wake") } }
      .environment(\.colorScheme, .dark)
      .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
  }

  private var upright: some View {
    VStack(spacing: 0) {
      top
      Spacer(minLength: 10)
      number(140)
      Spacer(minLength: 10)
      three(40)
      Spacer(minLength: 20)
      way
    }
  }
  /// On its side, what unlocks it is beside the figures.
  private var wide: some View {
    HStack(spacing: 24) {
      VStack(spacing: 0) {
        top
        Spacer(minLength: 0)
        number(104)
        Spacer(minLength: 0)
        three(34)
      }
      .frame(maxWidth: .infinity)
      way.frame(width: 150)
    }
  }

  private var top: some View {
    HStack(spacing: 8) {
      if let turn {
        Glyph("turn:\(turn.turn ?? "")", size: 30).foregroundStyle(Glow.accent)
        Text(turn.text).font(.title.weight(.bold)).monospacedDigit().foregroundStyle(Color.white)
      } else {
        Glyph(isLocked ? "lock" : "battery", size: 17)
        Text(ride.state == .paused ? "Paused" : "Still recording").font(.body)
      }
    }
    .foregroundStyle(Color.white.opacity(0.68))
    .frame(minHeight: 44)
  }
  @ViewBuilder private func number(_ size: CGFloat) -> some View {
    if let main = ride.main {
      OutNumber(value: main.value, size: size).accessibilityLabel(main.said)
      Text(main.unit).font(.title3).foregroundStyle(Color.white.opacity(0.68)).accessibilityHidden(true)
    }
  }
  private func three(_ size: CGFloat) -> some View {
    HStack(alignment: .top, spacing: 10) {
      ForEach(cells) { fig in
        VStack(spacing: 2) {
          OutNumber(value: fig.value, size: size).foregroundStyle(OutInk.of(fig.tone))
          Text(fig.unit).font(.footnote).foregroundStyle(Color.white.opacity(0.68)).lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(fig.said)
      }
    }
  }
  @ViewBuilder private var way: some View {
    if isLocked { OutHold(glyph: "lock", label: "Hold to unlock") { isLocked = false } } else {
      Text("Touch to see the rest").font(.body).foregroundStyle(Color.white.opacity(0.68)).multilineTextAlignment(.center).frame(minHeight: 60)
    }
  }
}
