// The week’s training, and what’s next of it. The page gives it to the app: the widgets’ own pass can’t read training.
import SwiftUI
import WidgetKit

struct TrainingWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "training", provider: LakeProvider(wants: .nothing, what: .training)) { entry in
      LakeWidget(lake: entry.lake, part: .peaks, isCalm: true, opens: entry.lake.train?.page ?? "/fitness") { TrainFaceView(lake: entry.lake, family: $0) }
    }
    .configurationDisplayName("Training")
    .description("Your week, and what’s next in it.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
    .contentMarginsDisabled()
  }
}

struct TrainFaceView: View {
  let lake: Lake
  let family: WidgetFamily
  @Environment(\.lakeInk) private var ink
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if let train = lake.train {
      switch family {
      case .accessoryCircular: round(train)
      case .systemMedium: medium(train)
      default: small(train)
      }
    } else {
      LakeNote(words: lake.note == WidgetSays.setUp ? WidgetSays.setUp : WidgetSays.noTraining, family: family)
    }
  }

  private func small(_ train: TrainFace) -> some View {
    // (the largest words need the whole width, so what’s pressed is up beside the week)
    let isLarge = type.isAccessibilitySize
    return VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: Look.space3) {
        WeekBars(bars: train.bars).frame(height: 32).accessibilityElement().accessibilityLabel("\(train.done) of \(train.of) sessions done this week")
        if isLarge { play(train) }
      }
      Spacer(minLength: isLarge ? 0 : Look.space2)
      HStack(alignment: .bottom, spacing: Look.space2) {
        words(train).frame(maxWidth: .infinity, alignment: .leading)
        if !isLarge { play(train) }
      }
    }
    .padding(.horizontal, train.start == nil ? Look.space4 : 14)
    .padding(.top, isLarge ? 14 : 18)
    .padding(.bottom, isLarge ? 10 : 14)
  }

  @ViewBuilder private func play(_ train: TrainFace) -> some View {
    if let start = train.start { Button(intent: OpenPlace(start)) { LakeButton(symbol: "play.fill") }.buttonStyle(.plain).accessibilityLabel("Start") }
  }

  private func medium(_ train: TrainFace) -> some View {
    ZStack(alignment: .bottom) {
      if !train.shape.isEmpty, !type.isAccessibilitySize {
        HillLine(shape: train.shape)
      } else {
        WeekBars(bars: train.bars).frame(width: 180, height: 34).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).padding(18).accessibilityHidden(true)
      }
      HStack(alignment: .bottom, spacing: Look.space3) {
        words(train).frame(maxWidth: .infinity, alignment: .leading)
        if let start = train.start { Button(intent: OpenPlace(start)) { LakeButton(words: "Start", symbol: "play.fill") }.buttonStyle(.plain) }
      }
      .padding(.horizontal, 18)
      .padding(.bottom, 14)
    }
  }

  private func words(_ train: TrainFace) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(train.title).font(family == .systemSmall ? Look.text(4).bold() : Look.text(5).bold()).lineLimit(family == .systemSmall && type.isAccessibilitySize ? 2 : 1).minimumScaleFactor(type.isAccessibilitySize ? 0.6 : 0.7)
      if !train.under.isEmpty { Text(train.under).font(Look.text(2)).lineLimit(1).minimumScaleFactor(type.isAccessibilitySize ? 0.6 : 0.75) }
    }
    .overLake(ink)
    .privacySensitive()
    .accessibilityElement(children: .combine)
  }

  private func round(_ train: TrainFace) -> some View {
    Gauge(value: Double(train.done), in: 0...Double(max(1, train.of))) {
      Text("Sessions")
    } currentValueLabel: {
      VStack(spacing: 0) {
        Image(systemName: WidgetWords.symbol(sport: train.sport)).font(Look.text(2)).widgetAccentable()
        Text("\(train.done)/\(train.of)").font(Look.text(1).bold())
      }
    }
    .gaugeStyle(.accessoryCircularCapacity)
    .privacySensitive()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(train.done) of \(train.of) sessions done this week")
  }
}

/// Seven days: what’s done in the colours of a sunrise, today in white, and the rest still to come.
struct WeekBars: View {
  let bars: [TrainFace.Bar]
  @Environment(\.lakeInk) private var ink

  var body: some View {
    GeometryReader { room in
      HStack(alignment: .bottom, spacing: 5) {
        ForEach(Array(bars.enumerated()), id: \.offset) { _, bar in
          RoundedRectangle(cornerRadius: 5, style: .continuous).fill(fill(bar)).frame(height: max(5, room.size.height * tall(bar)))
        }
      }
      .frame(maxHeight: .infinity, alignment: .bottom)
    }
  }

  private func tall(_ bar: TrainFace.Bar) -> CGFloat {
    switch bar {
    case .done(let tall), .today(let tall), .ahead(let tall): return CGFloat(tall)
    case .rest: return 0
    }
  }
  private func fill(_ bar: TrainFace.Bar) -> AnyShapeStyle {
    switch bar {
    case .done: return ink == .full ? AnyShapeStyle(LinearGradient(colors: [Color(red: 1, green: 0.82, blue: 0.48), Color(red: 0.957, green: 0.486, blue: 0.37)], startPoint: .top, endPoint: .bottom)) : AnyShapeStyle(Color.white.opacity(0.75))
    case .today: return AnyShapeStyle(Color.white)
    case .ahead, .rest: return AnyShapeStyle(Color.white.opacity(0.34))
    }
  }
}

/// How it goes from start to end, and its hardest place.
struct HillLine: View {
  let shape: [Double]
  @Environment(\.lakeInk) private var ink

  var body: some View {
    GeometryReader { room in
      let size: CGSize = room.size, points: [CGPoint] = shape.enumerated().map { i, v in CGPoint(x: size.width * CGFloat(i) / CGFloat(max(1, shape.count - 1)), y: size.height * (0.62 - 0.46 * CGFloat(v))) }
      let hot = Color(red: 0.957, green: 0.416, blue: 0.38), warm = Color(red: 1, green: 0.84, blue: 0.3)
      let line: AnyShapeStyle = ink == .full ? AnyShapeStyle(LinearGradient(colors: [hot, warm], startPoint: UnitPoint(x: 0, y: 0.12), endPoint: UnitPoint(x: 0, y: 0.62))) : AnyShapeStyle(Color.white)
      ZStack(alignment: .topLeading) {
        SmoothLine.path(points, down: size.height).fill(LinearGradient(colors: [Color(red: 1, green: 0.88, blue: 0.66).opacity(ink == .full ? 0.4 : 0.18), Color(red: 1, green: 0.88, blue: 0.66).opacity(0)], startPoint: .top, endPoint: .bottom))
        // (the colours are of the whole height, so the line’s measured by it too)
        Rectangle().fill(line).mask { SmoothLine.path(points).stroke(Color.white, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round)) }
        if let top = points.min(by: { $0.y < $1.y }) {
          Circle().fill(Color.white).frame(width: 10, height: 10).overlay { Circle().strokeBorder(ink == .full ? hot : Color.white, lineWidth: 2).frame(width: 15, height: 15) }.position(top)
        }
      }
    }
    .accessibilityHidden(true)
  }
}

/// A line through points, without corners.
enum SmoothLine {
  static func path(_ points: [CGPoint], down: CGFloat? = nil) -> Path {
    var path = Path()
    guard let first = points.first, let last = points.last else { return path }
    path.move(to: first)
    for i in 1..<max(1, points.count) {
      let a = points[max(0, i - 2)], b = points[i - 1], c = points[i], d = points[min(points.count - 1, i + 1)]
      path.addCurve(to: c, control1: CGPoint(x: b.x + (c.x - a.x) / 6, y: b.y + (c.y - a.y) / 6), control2: CGPoint(x: c.x - (d.x - b.x) / 6, y: c.y - (d.y - b.y) / 6))
    }
    if let down {
      path.addLine(to: CGPoint(x: last.x, y: down))
      path.addLine(to: CGPoint(x: first.x, y: down))
      path.closeSubpath()
    }
    return path
  }
}
