import SwiftUI

/// A whole day as one line: how warm, how wet or how windy, with rain rising from under it and the night darker at both ends. A finger slid along it is what the
/// sentence, and the lake, are of.
struct SkyDayCard: View {
  enum What: String, CaseIterable, Identifiable {
    case temp, rain, wind
    var id: String { rawValue }
    var symbol: String { self == .temp ? "thermometer.medium" : self == .rain ? "drop" : "wind" }
    var label: String { self == .temp ? "How warm" : self == .rain ? "Rain" : "Wind" }
  }
  let sky: SkyPart
  /// What time it is there, when it’s today.
  let now: Double?
  /// Another day’s been pressed, and its hours are on their way.
  let isComing: Bool
  @Binding var hour: Double?
  @State private var what: What = .temp
  @Environment(\.accessibilityReduceMotion) private var still

  private var hours: [SkyPart.Hour] { sky.hours ?? [] }
  private var first: Double { sky.at ?? now ?? hours[hours.count / 2].at }
  private var isEmpty: Bool { hours.count < 2 }

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      top
      if isEmpty { nothing } else {
        let at = hour ?? first, sums = RibbonSums(hours: hours.map(\.at), width: 0), one = hours[sums.near(at)]
        Ribbon(hours: hours, nights: sky.nights ?? [], what: what, at: at, hour: $hour)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel("\(sky.name), hour by hour")
          .accessibilityValue("\(hour == nil && now != nil ? "Now" : one.time): \(says(one))")
          .accessibilityAdjustableAction { way in step(sums, at, way == .increment ? 1 : -1) }
          .accessibilityIdentifier("ribbon")
        Text("\(Text(hour == nil && now != nil ? "Now" : one.time).bold()) \(says(one))")
          .font(.subheadline)
          .monospacedDigit()
          .fixedSize(horizontal: false, vertical: true)
          .padding(.horizontal, 16)
          .accessibilityHidden(true)
      }
    }
    .foregroundStyle(.white)
    .padding(.top, 5)
    .padding(.bottom, 13)
    .opacity(isComing ? 0.55 : 1)
    .animation(still ? nil : Animation.small, value: isComing)
    .skyCard()
  }

  private func says(_ one: SkyPart.Hour) -> String { what == .temp ? one.says.temp : what == .rain ? one.says.rain : one.says.wind }
  private func step(_ sums: RibbonSums, _ at: Double, _ by: Int) {
    let to = min(hours.count - 1, max(0, sums.near(at) + by))
    hour = hours[to].at
  }

  private var top: some View {
    HStack(spacing: 8) {
      Text(sky.name).font(.body.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7).accessibilityAddTraits(.isHeader)
      Spacer(minLength: 0)
      if hour != nil, now != nil {
        Button { withAnimation(still ? nil : Animation.page) { hour = nil } } label: {
          Text("Now").font(.subheadline.weight(.semibold)).padding(.horizontal, 13).frame(minHeight: 32).background(Color.white.opacity(0.18), in: Capsule()).frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
        .transition(.opacity)
        .accessibilityHint("Back to how it is now")
      }
      if !isEmpty { switches }
    }
    .padding(.leading, 16)
    .padding(.trailing, 10)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }

  private var switches: some View {
    HStack(spacing: 0) {
      ForEach(What.allCases) { one in
        Button { withAnimation(still ? nil : Animation.page) { what = one } } label: {
          Image(systemName: one.symbol)
            .font(.system(size: 16, weight: .semibold))
            .frame(width: 44, height: 30)
            .background { if what == one { Capsule().fill(Color.white.opacity(0.24)) } }
            .opacity(what == one ? 1 : 0.85)
            .frame(height: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
        .accessibilityLabel(one.label)
        .accessibilityAddTraits(what == one ? .isSelected : [])
      }
    }
    .background { Capsule().fill(Color.white.opacity(0.12)).frame(height: 36).padding(.horizontal, -3) }
    .padding(.horizontal, 3)
    .sensoryFeedback(.selection, trigger: what)
  }

  @ViewBuilder private var nothing: some View {
    if let none = sky.none {
      Text(none).font(.subheadline).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, minHeight: 90, alignment: .leading).padding(.horizontal, 16)
    } else {
      ProgressView().tint(.white).frame(maxWidth: .infinity, minHeight: 150).accessibilityLabel("Its hours are on their way")
    }
  }
}

/// Numbers that move from what they were to what they are.
struct Heights: VectorArithmetic {
  var all: [Double]
  static let zero = Heights(all: [])
  var magnitudeSquared: Double { all.reduce(0) { $0 + $1 * $1 } }
  mutating func scale(by: Double) { for i in all.indices { all[i] *= by } }
  private static func with(_ a: Heights, _ b: Heights, _ does: (Double, Double) -> Double) -> Heights {
    let n = max(a.all.count, b.all.count)
    return Heights(all: (0..<n).map { does($0 < a.all.count ? a.all[$0] : 0, $0 < b.all.count ? b.all[$0] : 0) })
  }
  static func + (a: Heights, b: Heights) -> Heights { with(a, b, +) }
  static func - (a: Heights, b: Heights) -> Heights { with(a, b, -) }
}

/// The line, or what’s under it: how high it is at each place along, 0 to 1.
struct RibbonLine: Shape {
  var heights: Heights
  let xs: [CGFloat]
  var isShade = false
  var animatableData: Heights {
    get { heights }
    set { heights = newValue }
  }

  func path(in rect: CGRect) -> Path {
    let n = min(xs.count, heights.all.count)
    guard n > 1 else { return Path() }
    let points: [CGPoint] = (0..<n).map { CGPoint(x: rect.minX + xs[$0], y: rect.maxY - rect.height * CGFloat(heights.all[$0])) }
    var path = Path()
    path.move(to: points[0])
    for i in 1..<n {
      let a = points[max(0, i - 2)], b = points[i - 1], c = points[i], e = points[min(n - 1, i + 1)], k: CGFloat = 0.17
      path.addCurve(to: c, control1: CGPoint(x: b.x + (c.x - a.x) * k, y: b.y + (c.y - a.y) * k), control2: CGPoint(x: c.x - (e.x - b.x) * k, y: c.y - (e.y - b.y) * k))
    }
    if isShade {
      path.addLine(to: CGPoint(x: points[n - 1].x, y: rect.maxY))
      path.addLine(to: CGPoint(x: points[0].x, y: rect.maxY))
      path.closeSubpath()
    }
    return path
  }
}
/// A bar for each, from the foot up. None where there’s nothing.
struct RibbonBars: Shape {
  var heights: Heights
  let xs: [CGFloat]
  var wide: CGFloat = 8
  var animatableData: Heights {
    get { heights }
    set { heights = newValue }
  }

  func path(in rect: CGRect) -> Path {
    var path = Path()
    for i in 0..<min(xs.count, heights.all.count) where heights.all[i] > 0.004 {
      let tall = max(3, rect.height * CGFloat(heights.all[i]))
      path.addRoundedRect(in: CGRect(x: rect.minX + xs[i] - wide / 2, y: rect.maxY - tall, width: wide, height: tall), cornerSize: CGSize(width: min(3.5, tall / 2), height: min(3.5, tall / 2)))
    }
    return path
  }
}

private struct Ribbon: View {
  let hours: [SkyPart.Hour]
  let nights: [[Double]]
  let what: SkyDayCard.What
  let at: Double
  @Binding var hour: Double?
  @State private var wide: CGFloat = 358
  @State private var isHeld = false
  @Environment(\.accessibilityReduceMotion) private var still

  private static let tall: CGFloat = 96

  private var line: [Double] {
    switch what {
    case .temp: hours.map { 0.4 + 0.5 * $0.t }
    case .rain: hours.map { _ in 0.02 }
    case .wind: hours.map { 0.05 + 0.85 * $0.w }
    }
  }
  private var bars: [Double] {
    switch what {
    case .temp: hours.map { 0.34 * $0.r }
    case .rain: hours.map { 0.9 * $0.r }
    case .wind: hours.map { _ in 0 }
    }
  }
  private var gusts: [Double]? { hours.allSatisfy { $0.g != nil } ? hours.map { 0.05 + 0.85 * ($0.g ?? 0) } : nil }

  private var ink: LinearGradient {
    if what != .temp { return LinearGradient(colors: [.white, .white], startPoint: .leading, endPoint: .trailing) }
    return LinearGradient(colors: hours.map { SkyInk.heat($0.warm) }, startPoint: .leading, endPoint: .trailing)
  }

  var body: some View {
    let sums = RibbonSums(hours: hours.map(\.at), width: Double(wide)), xs = hours.map { CGFloat(sums.x($0.at)) }
    VStack(spacing: 4) {
      ZStack(alignment: .topLeading) {
        night(sums)
        plot(xs)
        thumb(sums)
      }
      .frame(height: Self.tall)
      labels(sums)
    }
    .contentShape(Rectangle())
    .onTapGesture { spot in go(sums, spot.x) }
    .modifier(Slid { x in
      if let x {
        if !isHeld { isHeld = true }
        go(sums, x)
      } else { isHeld = false }
    })
    .sensoryFeedback(.selection, trigger: Int(at)) { _, _ in isHeld }
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
  }

  private func go(_ sums: RibbonSums, _ x: CGFloat) {
    let to = sums.at(Double(x))
    if hour != to { hour = to }
  }

  private func night(_ sums: RibbonSums) -> some View {
    ForEach(nights.indices, id: \.self) { n in
      if nights[n].count == 2 {
        let from = CGFloat(sums.x(nights[n][0])), to = CGFloat(sums.x(nights[n][1]))
        RoundedRectangle(cornerRadius: 9, style: .continuous).fill(Glow.hex(0x0a1230).opacity(0.28)).frame(width: max(0, to - from), height: Self.tall).offset(x: from)
      }
    }
  }

  private func plot(_ xs: [CGFloat]) -> some View {
    ZStack {
      RibbonBars(heights: Heights(all: bars), xs: xs, wide: max(4, min(12, wide / CGFloat(max(1, hours.count)) * 0.6))).fill(SkyInk.rain)
      RibbonLine(heights: Heights(all: line), xs: xs, isShade: true).fill(ink).opacity(what == .rain ? 0 : 0.26)
        .mask { LinearGradient(colors: [.black, .black.opacity(0.1)], startPoint: .top, endPoint: .bottom) }
      if let gusts, what == .wind { RibbonLine(heights: Heights(all: gusts), xs: xs).stroke(Color.white.opacity(0.75), style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [1, 6])) }
      RibbonLine(heights: Heights(all: line), xs: xs).stroke(ink, style: StrokeStyle(lineWidth: 4.5, lineCap: .round, lineJoin: .round)).opacity(what == .rain ? 0.35 : 1)
    }
    .frame(height: Self.tall)
  }

  private func thumb(_ sums: RibbonSums) -> some View {
    let x = CGFloat(sums.x(at)), high = sums.height(what == .rain ? bars : line, at), y = Self.tall * (1 - CGFloat(high)), one = hours[sums.near(at)]
    return ZStack(alignment: .topLeading) {
      Rectangle().fill(Color.white.opacity(0.75)).frame(width: 1.5, height: Self.tall).offset(x: x - 0.75)
      Circle()
        .fill(Color.white)
        .overlay { Circle().fill(what == .temp ? SkyInk.heat(one.warm) : what == .rain ? SkyInk.rain : Glow.accent).padding(5) }
        .frame(width: 19, height: 19)
        .shadow(color: SkyInk.night.opacity(0.35), radius: 3, y: 1)
        .scaleEffect(isHeld ? 1.3 : 1)
        .offset(x: x - 9.5, y: y - 9.5)
    }
    .animation(still ? nil : Animation.small, value: isHeld)
  }

  private func labels(_ sums: RibbonSums) -> some View {
    let marks = hours.filter { $0.at.truncatingRemainder(dividingBy: 6) == 0 }
    return ZStack(alignment: .topLeading) {
      Color.clear.frame(height: 18)
      ForEach(marks, id: \.at) { mark in
        let x = CGFloat(sums.x(mark.at)), from: CGFloat = 26
        Text(mark.time).font(.caption).monospacedDigit().opacity(0.85).fixedSize().frame(width: from * 2).offset(x: min(wide - from * 2 - 6, max(6, x - from)))
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    .accessibilityHidden(true)
  }
}
