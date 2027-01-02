import SwiftUI

/// The weather along a route: how high it goes and how the wind meets you all along it, and under that every time there is to leave. Each time’s here already, so moving it waits for nothing.
struct NearWayView: View {
  let part: NearWayPart
  /// The time that’s been moved to. Nil: the one it opens at.
  @State private var at: Int?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var near: Int { min(part.starts.count - 1, max(0, at ?? part.rest)) }

  var body: some View {
    let its = part.starts[near]
    VStack(alignment: .leading, spacing: 18) {
      if let wind = its.wind { NearWind(says: wind, to: its.to ?? 0, far: part.far) }
      if !its.spans.isEmpty { NearRoute(heights: part.heights, start: its) }
      if !its.sums.isEmpty { NearSumsRow(sums: its.sums) }
      words(its)
      if part.starts.count > 1 { NearLeave(starts: part.starts, own: part.own, at: Binding(get: { near }, set: { at = $0 })) }
      if let press = part.press, let word = part.word, near != part.own { go(press, "\(word) \(its.time)", its.time) }
    }
    .onChange(of: part.rest) { withAnimation(still ? nil : Animation.page) { at = nil } }
    // (another day has times of its own)
    .onChange(of: part.starts) { at = nil }
    .task(id: at) {
      // (once it rests there the page is told, so that what’s under this goes by the same time)
      guard let at, at != part.rest, part.starts.indices.contains(at), let look = part.look else { return }
      try? await Task.sleep(nanoseconds: 300_000_000)
      if !Task.isCancelled, part.starts.indices.contains(at) { native.press(look, value: part.starts[at].time) }
    }
  }

  private func words(_ its: NearWayPart.Start) -> some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(its.title).font(.title2.weight(.bold)).foregroundStyle(Ink.main)
      if let text = its.text { Text(text).font(.body).foregroundStyle(Ink.soft) }
      if let bad = its.bad { Text(bad).font(.body.weight(.medium)).foregroundStyle(Glow.words) }
    }
    .monospacedDigit()
    .fixedSize(horizontal: false, vertical: true)
    .contentTransition(.opacity)
    .animation(still ? nil : Animation.small, value: its.title)
    .padding(.horizontal, FitsRoom.side)
    .accessibilityElement(children: .combine)
  }
  private func go(_ press: String, _ label: String, _ time: String) -> some View {
    Button { native.press(press, value: time) } label: {
      Text(label)
        .font(.headline)
        .monospacedDigit()
        .contentTransition(still ? .identity : .numericText())
        .foregroundStyle(Glow.onAccent)
        .frame(maxWidth: .infinity, minHeight: 54)
        .background(Glow.go, in: Capsule())
        .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(part.busy == true)
    .opacity(part.busy == true ? 0.5 : 1)
    .accessibilityIdentifier("near-way-go")
  }
}

extension NearWayPart.Meets {
  /// Against you is violet, across is pale blue and behind is gold: each has its word as well, so that nobody needs to tell the colours apart.
  var ink: Color { self == .against ? Glow.hex(0x8f78e6) : self == .across ? Glow.hex(0x8fc4e8) : Glow.hex(0xf0b13c) }
}

/// Which way it blows as they set off, how hard, and how long the route is.
private struct NearWind: View {
  let says: String
  let to: Double
  let far: String
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(spacing: 12) {
      HStack(spacing: 8) {
        Image(systemName: "arrow.up").font(.subheadline.weight(.bold)).rotationEffect(.degrees(to)).animation(still ? nil : Animation.small, value: to)
        Text(says).font(.subheadline.weight(.semibold)).monospacedDigit().contentTransition(still ? .identity : .numericText())
      }
      .foregroundStyle(Ink.main)
      .padding(.horizontal, 15)
      .frame(minHeight: 40)
      .glass(20)
      Text(far).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft)
    }
    .padding(.horizontal, FitsRoom.side - 4)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Wind as you set off")
    .accessibilityValue("\(says), \(NearWind.named(to)). The route is \(far).")
  }
  /// The way it’s coming from, in a word.
  static func named(_ to: Double) -> String {
    let all = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]
    return "from the \(all[Int(((to + 180) / 45).rounded()) % 8])"
  }
}

/// The route as a band from one side of the phone to the other, as high as the ground is, in the colour of how the wind meets you. A finger along it is what the glass over it says.
private struct NearRoute: View {
  let heights: [Double]
  let start: NearWayPart.Start
  /// How far along a finger’s been. Nil: half way.
  @State private var part: Double?
  @State private var isHeld = false
  @State private var wide: CGFloat = 393
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows

  private static let tall: CGFloat = 150, band: CGFloat = 26
  private var near: Int? { NearSums.near(part ?? 0.5, start.stops.map(\.at)) }

  var body: some View {
    let stop: NearWayPart.Stop? = near.map { start.stops[$0] }
    let x: CGFloat = wide * CGFloat(stop?.at ?? 0.5)
    VStack(spacing: 8) {
      NearWayBubble(says: stop?.says ?? "", under: stop?.under ?? "", x: x, wide: wide)
      ZStack(alignment: .topLeading) {
        if let stop {
          Color.clear.frame(width: 46, height: 62).lens(23, held: isHeld).position(x: min(wide - 25, max(25, x)), y: high(stop.at)).allowsHitTesting(false)
        }
        NearBand(heights: heights, spans: start.spans, tall: Self.tall, band: Self.band)
        if let stop { Circle().fill(Color.white).overlay { Circle().strokeBorder(Ink.main.opacity(0.35), lineWidth: 1) }.frame(width: 14, height: 14).position(x: min(wide - 8, max(8, x)), y: high(stop.at)).allowsHitTesting(false) }
      }
      .frame(height: Self.tall)
    }
    .contentShape(Rectangle())
    .onTapGesture(coordinateSpace: .local) { spot in goes(spot.x) }
    .modifier(Slid { x in
      isHeld = x != nil
      if let x { goes(x) }
    })
    .fitsKeeps("near:way")
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .padding(.horizontal, -Room.side)
    .sensoryFeedback(.selection, trigger: near) { _, _ in isHeld }
    .onChange(of: shows) { _, now in if !now { part = nil } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("The wind along it")
    .accessibilityValue(stop.map { "\($0.says). \($0.under)" } ?? "")
    .accessibilityAdjustableAction { way in
      guard let near else { return }
      let to = near + (way == .increment ? 1 : -1)
      if start.stops.indices.contains(to) { part = start.stops[to].at }
    }
    .accessibilityIdentifier("near-way-route")
  }

  private func high(_ at: Double) -> CGFloat { NearBand.y(NearSums.rise(at, heights), Self.tall, Self.band) }
  private func goes(_ x: CGFloat) {
    let to = NearSums.part(Double(x), of: Double(wide))
    withAnimation(still ? nil : .interactiveSpring(response: 0.2, dampingFraction: 0.86)) { part = to }
  }
}

/// What’s said of a place along it, in two lines.
private struct NearWayBubble: View {
  let says: String
  let under: String
  let x: CGFloat
  let wide: CGFloat
  @State private var own: CGFloat = 180

  var body: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(says).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main)
      Text(under).font(.footnote).foregroundStyle(Ink.soft)
    }
    .monospacedDigit()
    .padding(.horizontal, 15)
    .padding(.vertical, 9)
    .glass(18)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { own = $0 }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: max(80, wide - 2 * Room.side), alignment: .leading)
    .offset(x: CGFloat(NearSums.left(Double(min(own, wide - 2 * Room.side)), over: Double(x), in: Double(wide), side: Double(Room.side))))
    .frame(maxWidth: .infinity, alignment: .leading)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .opacity(says.isEmpty ? 0 : 1)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

private struct NearBand: View {
  let heights: [Double]
  let spans: [NearWayPart.Span]
  let tall: CGFloat
  let band: CGFloat

  /// Its middle, for how high it is there.
  static func y(_ rise: Double, _ tall: CGFloat, _ band: CGFloat) -> CGFloat { tall - band / 2 - 8 - CGFloat(rise) * (tall - band - 20) }

  var body: some View {
    Canvas { context, size in
      let count = 160
      var top = Path()
      var ground = Path()
      for n in 0...count {
        let part = Double(n) / Double(count)
        let spot = CGPoint(x: size.width * CGFloat(part), y: NearBand.y(NearSums.rise(part, heights), tall, band))
        if n == 0 { top.move(to: spot) } else { top.addLine(to: spot) }
      }
      ground = top
      ground.addLine(to: CGPoint(x: size.width, y: size.height))
      ground.addLine(to: CGPoint(x: 0, y: size.height))
      ground.closeSubpath()
      var from: CGFloat = 0
      for span in spans {
        let to: CGFloat = size.width * CGFloat(span.to)
        let piece = CGRect(x: from, y: -20, width: max(0, to - from), height: size.height + 40)
        var its = context
        its.clip(to: Path(piece))
        its.fill(ground, with: .color(span.as.ink.opacity(0.14)))
        its.stroke(top, with: .color(span.as.ink), style: StrokeStyle(lineWidth: band, lineCap: .butt, lineJoin: .round))
        from = to
      }
    }
    .frame(height: tall)
    .accessibilityHidden(true)
  }
}

private struct NearSumsRow: View {
  let sums: [NearWayPart.Sum]
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let all = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(alignment: .top, spacing: 10))
    all {
      ForEach(sums, id: \.as) { sum in
        VStack(alignment: .leading, spacing: 2) {
          Text(sum.value).font(.title.weight(.bold)).monospacedDigit().foregroundStyle(Ink.main).lineLimit(1).minimumScaleFactor(0.6).contentTransition(still ? .identity : .numericText())
          HStack(spacing: 6) {
            Circle().fill(sum.as.ink).frame(width: 9, height: 9)
            Text(sum.label).font(.subheadline).foregroundStyle(Ink.soft)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Wind \(sum.label.lowercased())")
        .accessibilityValue(sum.value)
      }
    }
    .padding(.horizontal, FitsRoom.side)
  }
}

/// Every time there is to leave, on glass, with when they’d be back under the one it’s at.
private struct NearLeave: View {
  let starts: [NearWayPart.Start]
  let own: Int?
  @Binding var at: Int
  @State private var wide: CGFloat = 360
  @State private var isHeld = false
  @Environment(\.accessibilityReduceMotion) private var still

  private static let knob: CGFloat = 132
  private var part: CGFloat { CGFloat(at) / CGFloat(max(1, starts.count - 1)) }

  var body: some View {
    let its = starts[at]
    VStack(spacing: 6) {
      ZStack(alignment: .leading) {
        Color.clear.frame(maxWidth: .infinity, minHeight: 58).glass(29)
        if let own { Capsule().fill(Glow.words).frame(width: 3, height: 22).offset(x: Self.knob / 2 + (wide - Self.knob) * CGFloat(own) / CGFloat(max(1, starts.count - 1)) - 1.5) }
        VStack(spacing: 0) {
          Text(its.time).font(.headline)
          Text(its.back).font(.caption).opacity(0.85)
        }
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .foregroundStyle(Glow.onAccent)
        .frame(width: Self.knob, height: 50)
        .background(Glow.go, in: Capsule())
        .scaleEffect(isHeld && !still ? 1.04 : 1)
        .offset(x: 4 + (wide - Self.knob - 8) * part)
      }
      .contentShape(Rectangle())
      .onTapGesture(coordinateSpace: .local) { spot in goes(spot.x) }
      .modifier(Slid { x in
        isHeld = x != nil
        if let x { goes(x) }
      })
      .fitsKeeps("near:leave")
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
      HStack {
        Text(starts.first?.time ?? "")
        Spacer()
        Text(starts.last?.time ?? "")
      }
      .font(.footnote)
      .monospacedDigit()
      .foregroundStyle(Ink.soft)
      .padding(.horizontal, 14)
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
    .sensoryFeedback(.selection, trigger: at) { _, _ in isHeld }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Leave at")
    .accessibilityValue("\(its.time), \(its.back)\(own == at ? ", the ride’s own time" : "")")
    .accessibilityAdjustableAction { way in
      let to = at + (way == .increment ? 1 : -1)
      if starts.indices.contains(to) { at = to }
    }
    .accessibilityIdentifier("near-way-leave")
  }

  private func goes(_ x: CGFloat) {
    let room: CGFloat = max(1, wide - Self.knob), part = NearSums.part(Double(x - Self.knob / 2), of: Double(room))
    let to = Int((part * Double(starts.count - 1)).rounded())
    guard to != at else { return }
    withAnimation(still ? nil : .interactiveSpring(response: 0.18, dampingFraction: 0.9)) { at = to }
  }
}
