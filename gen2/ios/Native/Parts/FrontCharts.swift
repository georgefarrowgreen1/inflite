import SwiftUI

/// How fit they are against how tired: both lines on one picture, and where that puts them between fresh and too much.
struct FrontBalanceView: View {
  let part: FrontBalance
  @State private var held: Int?
  @State private var wide: CGFloat = 340
  @State private var drawn: Double = 0
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 38

  /// The one that’s held, for as long as there is one there: the page may have been made again with fewer.
  private var on: Int? { held.flatMap { part.days.indices.contains($0) ? $0 : nil } }
  private static let tall: CGFloat = 160
  private static let tired = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 1, green: 0.56, blue: 0.604, alpha: 1) : UIColor(red: 0.74, green: 0.16, blue: 0.25, alpha: 1) })

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(part.title).font(.title2.weight(.bold)).tracking(-0.5).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true)
      figures.padding(.top, 10).padding(.bottom, 12)
      chart.frame(height: Self.tall).onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
      HStack {
        Text(on.map { part.days[$0].label } ?? part.ends.first ?? "")
        Spacer(minLength: 8)
        if on == nil { Text(part.ends.last ?? "") }
      }
      .font(.footnote)
      .foregroundStyle(Ink.soft)
      .padding(.top, 10)
      FrontScale(at: part.at, marks: part.marks).padding(.top, 22)
    }
    .padding(.horizontal, 4)
    .padding(.top, 22)
    .padding(.bottom, 6)
    .contentShape(Rectangle())
    .onTapGesture { native.open(part.href) }
    .modifier(Slid { x in slide(x) })
    .onChange(of: part.days.count) { _, _ in held = nil }
    .sensoryFeedback(.selection, trigger: held) { _, now in now != nil }
    .firstSeen { withAnimation(still ? nil : .easeInOut(duration: 1.1)) { drawn = 1 } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(part.title). \(part.about)")
    .accessibilityValue(on.map { "\(part.days[$0].label), \(part.days[$0].value)" } ?? "")
    .accessibilityAddTraits(.isButton)
    .accessibilityAdjustableAction { way in
      guard !part.days.isEmpty else { return }
      let last = part.days.count - 1, now = on ?? last
      held = way == .increment ? min(last, now + 1) : max(0, now - 1)
    }
    .accessibilityAction { native.open(part.href) }
  }

  private func slide(_ x: CGFloat?) { held = x.flatMap { FrontSums.day(Double($0) - 4, from: 0, to: Double(wide), count: part.days.count) } }

  /// The two figures, or what they were on the day under the finger.
  private var figures: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 26))
    return across {
      figure(part.a, was: 0).foregroundStyle(Ink.main)
      figure(part.b, was: 1).foregroundStyle(Self.tired)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func figure(_ one: FrontBalance.Figure, was at: Int) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 4) {
      Text.close(on.flatMap { FrontSums.numbers(part.days[$0].value, at) } ?? one.value, by: -1).font(.system(size: large, weight: .bold)).monospacedDigit().contentTransition(still ? .identity : .numericText())
      Text(one.label).font(.body.weight(.semibold))
    }
    .lineLimit(1)
    .minimumScaleFactor(0.6)
    .animation(still ? nil : Animation.small, value: held)
  }

  private var chart: some View {
    let lines = FrontSums.spread(part.days), a = points(lines.a), b = points(lines.b)
    return ZStack(alignment: .topLeading) {
      FrontCurve(points: a, isClosed: true)
        .fill(LinearGradient(colors: [Glow.hex(0xffb765).opacity(0.5), Glow.hex(0xffb765).opacity(0)], startPoint: .top, endPoint: .bottom))
        .opacity(drawn)
      FrontGap(a: a, b: b).fill(Glow.hex(0xff6f7d).opacity(0.2)).opacity(drawn)
      FrontCurve(points: b).trim(from: 0, to: drawn).stroke(Glow.hex(0xf5606f), style: StrokeStyle(lineWidth: 3.5, lineCap: .round, lineJoin: .round))
      FrontCurve(points: a).trim(from: 0, to: drawn).stroke(Glow.hex(0xf6a64f), style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
      let n = on ?? a.count - 1
      if a.indices.contains(n) {
        if on != nil { Rectangle().fill(Ink.line).frame(width: 1.5, height: Self.tall).offset(x: a[n].x - 0.75) }
        Circle().fill(Glow.hex(0xf5606f)).frame(width: 13, height: 13).position(b[n]).opacity(drawn)
        Circle().fill(Color.white).overlay { Circle().strokeBorder(Glow.hex(0xf6a64f), lineWidth: 3) }.frame(width: 16, height: 16).position(a[n]).opacity(drawn)
      }
    }
    .accessibilityHidden(true)
  }

  private func points(_ all: [Double]) -> [CGPoint] {
    all.indices.map { i in CGPoint(x: wide * CGFloat(i) / CGFloat(max(1, all.count - 1)), y: Self.tall - 2 - (Self.tall - 14) * CGFloat(all[i])) }
  }
}

/// What’s between the two of them.
private struct FrontGap: Shape {
  let a: [CGPoint]
  let b: [CGPoint]

  func path(in rect: CGRect) -> Path {
    var path = Path()
    guard a.count > 1, a.count == b.count else { return path }
    path.move(to: a[0])
    for p in a.dropFirst() { path.addLine(to: p) }
    for p in b.reversed() { path.addLine(to: p) }
    path.closeSubpath()
    return path
  }
}

/// Fresh to too much, and where they are.
private struct FrontScale: View {
  let at: Double
  let marks: [String]
  @State private var isIn = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 13) {
      GeometryReader { room in
        let x = CGFloat(still || isIn ? at : 0) * room.size.width
        ZStack {
          Capsule().fill(LinearGradient(
            stops: [.init(color: Glow.hex(0x6fb1ea), location: 0), .init(color: Glow.hex(0x55b98d), location: 0.36), .init(color: Glow.hex(0xf3b13e), location: 0.62), .init(color: Glow.hex(0xf0803c), location: 0.8), .init(color: Glow.hex(0xea5148), location: 1)],
            startPoint: .leading, endPoint: .trailing))
          Circle().fill(Color.white).padding(5).background(Room.ground, in: Circle())
            .frame(width: 30, height: 30)
            .shadow(color: Color.black.opacity(0.3), radius: 5, y: 2)
            .position(x: min(room.size.width - 11, max(11, x)), y: room.size.height / 2)
        }
      }
      .frame(height: 16)
      HStack {
        ForEach(marks.indices, id: \.self) { i in
          if i > 0 { Spacer(minLength: 4) }
          Text(marks[i])
        }
      }
      .font(.footnote.weight(.medium))
      .foregroundStyle(Ink.soft)
    }
    .firstSeen { withAnimation(still ? nil : .spring(response: 0.9, dampingFraction: 0.8)) { isIn = true } }
  }
}

// MARK: - Their week

struct FrontWeek: View {
  let part: FrontSeven
  @State private var isUp = false
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  private static let tall: CGFloat = 142
  private func minutes(_ day: FrontSeven.Day) -> Double { day.bits.reduce(0) { $0 + $1.wide } }

  var body: some View {
    let most = part.days.map { minutes($0) }.max() ?? 0
    VStack(alignment: .leading, spacing: 10) {
      FrontTitle(title: part.title, end: part.end)
      HStack(alignment: .bottom, spacing: 3) {
        ForEach(part.days.indices, id: \.self) { n in
          let day = part.days[n]
          Button { native.open(day.href) } label: { column(day, FrontSums.tall(minutes(day), most: most), n) }
            .buttonStyle(Pressing())
            .grows(day.href, corner: 19)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(day.today == true ? "Today, \(day.name)" : day.name)
            .accessibilityValue(day.says)
            .accessibilityAddTraits(.isButton)
        }
      }
    }
    .firstSeen { isUp = true }
  }

  private func column(_ day: FrontSeven.Day, _ high: Double, _ n: Int) -> some View {
    VStack(spacing: 10) {
      Spacer(minLength: 0)
      if day.bits.isEmpty { Capsule().fill(Ink.fill).frame(width: 28, height: 4) } else {
        PlanShape(pieces: day.bits, gap: 1, round: 2)
          .frame(height: 92 * CGFloat(high))
          .padding(.horizontal, 6)
          .opacity(day.is == .done ? 1 : 0.42)
          .scaleEffect(y: still || isUp ? 1 : 0.02, anchor: .bottom)
          .animation(still ? nil : Animation.page.delay(Double(n) * 0.045), value: isUp)
      }
      mark(day)
    }
    .padding(.bottom, 9)
    .frame(maxWidth: .infinity)
    .frame(height: Self.tall)
    .background { if day.today == true { RoundedRectangle(cornerRadius: 19, style: .continuous).fill(scheme == .dark ? AnyShapeStyle(Color.white.opacity(0.13)) : AnyShapeStyle(Room.paper)) } }
    .contentShape(Rectangle())
  }

  @ViewBuilder private func mark(_ day: FrontSeven.Day) -> some View {
    if day.is == .done {
      Image(systemName: "checkmark").font(.system(size: 11, weight: .heavy)).foregroundStyle(Color.white).frame(width: 22, height: 22).background(Glow.hex(0xd9741a), in: Circle())
    } else {
      Text(day.short).font(.footnote.weight(day.today == true ? .bold : .semibold)).foregroundStyle(day.today == true ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Ink.soft)).frame(height: 22).dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }
  }
}

// MARK: - Their body

struct FrontBody: View {
  let part: FrontVitals
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 9)) : AnyLayout(HStackLayout(alignment: .top, spacing: 9))
    VStack(alignment: .leading, spacing: 10) {
      FrontTitle(title: part.title, end: part.end)
      across {
        ForEach(part.items) { one in
          Button { native.open(one.href) } label: { FrontVital(one: one) }
            .buttonStyle(Pressing())
            .grows(corner: 22)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(one.name)
            .accessibilityValue(one.says)
            .accessibilityAddTraits(.isButton)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
    }
  }
}

/// A figure, and where it lies in what’s usual for them.
private struct FrontVital: View {
  let one: FrontVitals.One
  @ScaledMetric(relativeTo: .title2) private var large: CGFloat = 27

  private var isOff: Bool { one.off == true }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      icon.frame(height: 24)
      HStack(alignment: .firstTextBaseline, spacing: 3) {
        Text(one.value).font(.system(size: large, weight: .bold)).tracking(-0.7).foregroundStyle(Ink.main)
        if let unit = one.unit { Text(unit).font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft) }
      }
      .monospacedDigit()
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      .padding(.top, 7)
      Text(one.name).font(.footnote).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.7)
      if let at = one.at, let low = one.low, let high = one.high { track(at, low, max(low, high)).padding(.top, 12) }
      Spacer(minLength: 0)
    }
    .padding(14)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .card(22)
    .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
  }

  @ViewBuilder private var icon: some View {
    if one.id == "rest" { SmallHeart(rate: Double(one.value)) } else {
      Group { if one.id == "hrv" { Image(systemName: "waveform.path.ecg").font(.system(size: 17, weight: .semibold)) } else { Glyph(one.glyph, size: 19) } }
        .foregroundStyle(isOff ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.soft))
    }
  }

  private func track(_ at: Double, _ low: Double, _ high: Double) -> some View {
    GeometryReader { room in
      let wide = room.size.width
      ZStack(alignment: .leading) {
        Capsule().fill(Ink.fill)
        Capsule().fill(Glow.hex(0x55b98d).opacity(0.65)).frame(width: max(6, wide * CGFloat(high - low))).offset(x: wide * CGFloat(low))
        Circle().fill(isOff ? AnyShapeStyle(Glow.hex(0xf0913c)) : AnyShapeStyle(Ink.main)).frame(width: 12, height: 12).offset(x: min(wide - 12, max(0, wide * CGFloat(at) - 6)))
      }
    }
    .frame(height: 6)
  }
}
