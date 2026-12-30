import SwiftUI

/// A race at dusk: how long there is, large, and its course’s hills as the edge of the page. A finger along them says how high it is there and how far
/// in; pressed, it opens. With no course known the edge is only a low rise, and nothing’s said of it.
struct RaceHero: View {
  private let part: RaceBit
  private let shape: [Double]
  private let tall: CGFloat
  /// How far down its words begin.
  private let top: CGFloat
  /// Where the finger is, 0 to 1.
  @State private var at: Double?
  @State private var drawn: Double = 0
  @State private var wide: CGFloat = 390
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: RaceBit, tall: CGFloat, top: CGFloat) {
    self.part = part
    self.tall = tall
    self.top = top
    shape = LineSums.shape(part.heights ?? [], most: 200)
  }

  private var isKnown: Bool { shape.count > 1 }
  private var spots: [RaceBit.Spot] { part.spots ?? [] }
  private func spot(_ at: Double) -> RaceBit.Spot? {
    guard isKnown, !spots.isEmpty else { return nil }
    return spots[min(spots.count - 1, max(0, Int((at * Double(spots.count - 1)).rounded())))]
  }

  var body: some View {
    ZStack(alignment: .topLeading) {
      RaceDusk()
      RaceWords(part: part).padding(.top, top)
      RaceEdge(shape: isKnown ? shape : RaceRidge.low, isKnown: isKnown, steeps: part.steeps ?? [], drawn: still ? 1 : drawn, at: at, says: at.flatMap { spot($0) })
        .frame(height: RaceRidge.tall)
        .frame(maxHeight: .infinity, alignment: .bottom)
    }
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
    .contentShape(Rectangle())
    .onTapGesture { if let href = part.href { native.open(href) } }
    .modifier(Slid { x in slide(x) })
    .onChange(of: shows, initial: true) { _, now in if now, drawn == 0 { withAnimation(still ? nil : .easeInOut(duration: 1.3)) { drawn = 1 } } }
    .sensoryFeedback(.selection, trigger: at.map { Int($0 * 32) }) { _, now in now != nil }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue(at.flatMap { spot($0) }.map { "\($0.at), \($0.high), \($0.steep)" } ?? "")
    .accessibilityAdjustableAction { way in
      guard isKnown else { return }
      switch way {
      case .increment: at = min(1, (at ?? -0.05) + 0.05)
      case .decrement: at = max(0, (at ?? 0.05) - 0.05)
      @unknown default: break
      }
    }
    .accessibilityAction { if let href = part.href { native.open(href) } }
  }

  private func slide(_ x: CGFloat?) {
    guard isKnown else { return }
    let to = x.map { min(1, max(0, Double($0 / wide))) }
    // (it’s under the finger at once, and goes gently)
    if to == nil { withAnimation(still ? nil : .easeOut(duration: 0.35)) { at = nil } } else { at = to }
  }
}

/// The sky, and two ranges far off. It never changes, so it’s one drawing.
private struct RaceDusk: View {
  var body: some View {
    ZStack {
      LinearGradient(
        stops: [.init(color: Glow.hex(0x2a1c4b), location: 0), .init(color: Glow.hex(0x5d2f5f), location: 0.38), .init(color: Glow.hex(0xb9566a), location: 0.66), .init(color: Glow.hex(0xf0a070), location: 0.92)],
        startPoint: .top, endPoint: .bottom)
      Canvas { scene, size in
        scene.fill(range(size, 0.36, 0.05, 2.1), with: .color(Glow.hex(0x8d4568).opacity(0.55)))
        scene.fill(range(size, 0.27, 0.045, 5.3), with: .color(Glow.hex(0x552a58).opacity(0.7)))
      }
    }
    .accessibilityHidden(true)
  }

  private nonisolated func range(_ size: CGSize, _ foot: Double, _ high: Double, _ from: Double) -> Path {
    var path = Path()
    path.move(to: CGPoint(x: 0, y: size.height))
    for i in 0...80 {
      let n = Double(i) / 80, up = foot + high * (sin(n * 7 + from) + 0.5 * sin(n * 17 + from * 2) + 0.25 * sin(n * 31))
      path.addLine(to: CGPoint(x: size.width * CGFloat(n), y: size.height * CGFloat(1 - up)))
    }
    path.addLine(to: CGPoint(x: size.width, y: size.height))
    path.closeSubpath()
    return path
  }
}

private struct RaceWords: View {
  let part: RaceBit
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(part.name).font(.headline).opacity(0.94).lineLimit(2)
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        Text(part.big)
          .font(.system(size: part.unit == nil ? 64 : 112, weight: .bold))
          .tracking(-3)
          .monospacedDigit()
          .lineLimit(1)
          .minimumScaleFactor(0.4)
          .contentTransition(still ? .opacity : .numericText())
        if let unit = part.unit { Text(unit).font(.title2.weight(.semibold)).lineLimit(1).fixedSize() }
      }
      .animation(still ? nil : Animation.small, value: part.big)
      Text(part.when).font(.body.weight(.medium)).opacity(0.95).lineLimit(2)
    }
    .foregroundStyle(Color.white)
    .shadow(color: Color.black.opacity(0.35), radius: 8, y: 1)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 20)
    // (they’re words on a picture: at the very largest they’d cover it, and VoiceOver has them all)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }
}

/// The hills themselves, the page’s own colour below, with a line of light along them and how steep the hardest of them are.
private struct RaceEdge: View {
  let shape: [Double]
  let isKnown: Bool
  let steeps: [RaceBit.Steep]
  let drawn: Double
  let at: Double?
  let says: RaceBit.Spot?

  var body: some View {
    GeometryReader { room in
      let size = room.size
      ZStack(alignment: .topLeading) {
        RaceRidge(heights: shape, isClosed: true).fill(Room.ground)
        if isKnown {
          RaceRidge(heights: shape, isClosed: false)
            .trim(from: 0, to: drawn)
            .stroke(Color.white, style: StrokeStyle(lineWidth: 3.5, lineCap: .round, lineJoin: .round))
            .shadow(color: Color.black.opacity(0.18), radius: 3, y: 1)
          ForEach(steeps, id: \.at) { steep in
            RacePill(text: steep.grade)
              .position(place(steep.at, size, up: 26, half: 30))
              .opacity(at == nil && drawn >= 1 ? 1 : 0)
              .animation(.easeOut(duration: 0.25), value: at == nil)
          }
          if let at {
            let here = RaceRidge.place(shape, at, in: size)
            Rectangle().fill(Ink.line).frame(width: 1.5, height: max(0, size.height - here.y)).offset(x: here.x - 0.75, y: here.y)
            Circle().fill(Color.white).overlay { Circle().strokeBorder(Glow.hex(0xef8f2e), lineWidth: 4.5) }.frame(width: 24, height: 24).shadow(color: Color.black.opacity(0.3), radius: 4, y: 1).position(here)
            if let says { RaceSaid(spot: says).position(place(at, size, up: 48, half: 92)) }
          }
        }
      }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  /// Over somewhere along it, and never off the side.
  private func place(_ at: Double, _ size: CGSize, up: CGFloat, half: CGFloat) -> CGPoint {
    let here = RaceRidge.place(shape, at, in: size)
    return CGPoint(x: min(size.width - half - 8, max(half + 8, here.x)), y: here.y - up)
  }
}

private struct RacePill: View {
  let text: String

  var body: some View {
    Text(text)
      .font(.footnote.weight(.bold))
      .monospacedDigit()
      .foregroundStyle(Color.white)
      .padding(.horizontal, 10)
      .frame(height: 26)
      .background(Glow.hex(0x140e1e).opacity(0.66), in: Capsule())
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
  }
}

private struct RaceSaid: View {
  let spot: RaceBit.Spot

  var body: some View {
    VStack(spacing: 0) {
      Text(spot.high).font(.subheadline.weight(.bold))
      Text("\(spot.at), \(spot.steep.lowercased())").font(.footnote.weight(.medium)).opacity(0.92)
    }
    .monospacedDigit()
    .lineLimit(1)
    .foregroundStyle(Color.white)
    .padding(.horizontal, 14)
    .padding(.vertical, 7)
    .frame(minWidth: 150)
    .fixedSize()
    .background(Glow.hex(0x140e1e).opacity(0.78), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
  }
}

/// Hills from one side of the page to the other.
struct RaceRidge: Shape {
  let heights: [Double]
  let isClosed: Bool

  static let tall: CGFloat = 178
  /// Where there’s no course: a rise the page has of its own.
  static let low: [Double] = (0..<40).map { i in 0.1 + 0.09 * sin(Double(i) / 39 * 5.4 + 0.6) }

  /// (with room over the highest for its pill, and some of the page under the lowest)
  nonisolated static func place(_ heights: [Double], _ part: Double, in size: CGSize) -> CGPoint {
    guard heights.count > 1 else { return CGPoint(x: size.width * CGFloat(part), y: size.height) }
    let x = min(1, max(0, part)) * Double(heights.count - 1), a = min(Int(x), heights.count - 2)
    let y = heights[a] + (heights[a + 1] - heights[a]) * (x - Double(a)), foot: CGFloat = 16, crest: CGFloat = 34
    return CGPoint(x: size.width * CGFloat(min(1, max(0, part))), y: size.height - foot - (size.height - foot - crest) * CGFloat(y))
  }

  func path(in rect: CGRect) -> Path {
    var path = Path()
    guard heights.count > 1 else { return path }
    let all: [CGPoint] = heights.indices.map { Self.place(heights, Double($0) / Double(heights.count - 1), in: rect.size) }
    path.move(to: all[0])
    for i in 1..<all.count {
      let a = all[i - 1], b = all[i], half = CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2)
      if i == 1 { path.addLine(to: half) } else { path.addQuadCurve(to: half, control: a) }
    }
    path.addLine(to: all[all.count - 1])
    if isClosed {
      path.addLine(to: CGPoint(x: rect.width, y: rect.height))
      path.addLine(to: CGPoint(x: 0, y: rect.height))
      path.closeSubpath()
    }
    return path
  }
}
