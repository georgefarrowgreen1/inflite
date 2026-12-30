import SwiftUI

/// Their heart, beating at the rate it says: the line runs on for as long as the page is looked at.
struct BeatPartView: View {
  private let part: BeatPart
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows
  /// (scrolled away, it isn’t drawn)
  @State private var isSeen = true

  init(_ part: BeatPart) { self.part = part }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      BeatWords(part: part)
      TimelineView(.animation(minimumInterval: 1 / 60, paused: still || !shows || !isSeen)) { time in
        // (with less motion it’s a line, and stays one)
        let along = still ? 0.9 : BeatSums.along(time.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 86400), rate: part.rate)
        Canvas { scene, size in BeatDraw.draw(&scene, size, along: along) }
      }
      .frame(height: 170)
      .padding(.horizontal, -Room.card)
    }
    .padding(.horizontal, Room.card)
    .padding(.top, Room.card)
    .card()
    .onScrollVisibilityChange(threshold: 0.01) { isSeen = $0 }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.label)
    .accessibilityValue([part.value, part.detail].compactMap { $0 }.joined(separator: ", "))
  }
}

private struct BeatWords: View {
  let part: BeatPart
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 52
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 9))
    VStack(alignment: .leading, spacing: 2) {
      across {
        Text(part.value)
          .font(.system(size: size, weight: .bold))
          .tracking(-1.5)
          .monospacedDigit()
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .contentTransition(still ? .identity : .numericText())
          .animation(Animation.small, value: part.value)
          .foregroundStyle(Ink.main)
        Text(part.label).font(.body).foregroundStyle(Ink.soft)
      }
      if let detail = part.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private enum BeatDraw {
  /// How many beats there’s room for.
  static let wide = 2.4

  static func draw(_ scene: inout GraphicsContext, _ size: CGSize, along: Double) {
    let end = size.width - 35, low = size.height * 0.66, high = size.height * 0.46
    guard end > 0 else { return }
    func place(_ x: CGFloat) -> CGPoint { CGPoint(x: x, y: low - high * CGFloat(BeatSums.line(along - Double((end - x) / size.width) * wide))) }
    var path = Path()
    path.move(to: place(0))
    var x: CGFloat = 1
    while x <= end {
      path.addLine(to: place(x))
      x += 1
    }
    let red = Glow.hex(0xe8486f), colours = Gradient(stops: [.init(color: red.opacity(0), location: 0), .init(color: red.opacity(0.7), location: 0.5), .init(color: red, location: 1)])
    scene.stroke(path, with: .linearGradient(colours, startPoint: .zero, endPoint: CGPoint(x: size.width, y: 0)), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
    let dot = place(end)
    scene.fill(Path(ellipseIn: CGRect(x: dot.x - 13, y: dot.y - 13, width: 26, height: 26)), with: .color(red.opacity(0.18)))
    scene.fill(Path(ellipseIn: CGRect(x: dot.x - 6.5, y: dot.y - 6.5, width: 13, height: 13)), with: .color(red))
  }
}

/// A heart as small as a word, that beats at their own rate.
struct SmallHeart: View {
  let rate: Double?
  var size: CGFloat = 17
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows

  var body: some View {
    TimelineView(.animation(minimumInterval: 1 / 60, paused: still || !shows || rate == nil)) { time in
      let along = still || rate == nil ? 0.9 : BeatSums.along(time.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 86400), rate: rate ?? 60)
      Image(systemName: "heart.fill")
        .font(.system(size: size, weight: .semibold))
        .foregroundStyle(Glow.hex(0xe0507a))
        .scaleEffect(BeatSums.swell(along))
    }
    .accessibilityHidden(true)
  }
}
