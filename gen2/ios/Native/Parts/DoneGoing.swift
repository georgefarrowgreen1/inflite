import SwiftUI

private let yearInk = Glow.hex(0xef8f2e)

/// How far they are this year against the last, and both years as lines to slide along: the figure’s what it was by that day.
struct DoneYears: View {
  let part: YearsBit
  let id: String
  @State private var held: Int?
  @State private var isHeld = false
  @State private var wide: CGFloat = 390
  @State private var drawn = false
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 62
  @Environment(\.accessibilityReduceMotion) private var still

  private static let tall: CGFloat = 218
  private var sums: YearsSums { YearsSums(count: part.items.count, width: Double(wide), height: Double(Self.tall)) }
  private var at: Int { min(max(0, held ?? part.on), max(0, part.items.count - 1)) }

  var body: some View {
    if part.items.indices.contains(at) {
      let spot = part.items[at]
      VStack(alignment: .leading, spacing: 0) {
        said(spot)
        chart(spot)
        ticks
        ChoosePartView(ChoosePart(label: part.choose.label, title: nil, items: part.choose.items, on: part.choose.on), id: id).padding(.top, 12)
      }
      .padding(.bottom, 10)
      .sensoryFeedback(.selection, trigger: at / 4) { _, _ in isHeld }
      .onChange(of: part.choose.on) { _, _ in held = nil }
      .task(id: isHeld) {
        // (it stays a moment, to be read, before it goes back to today)
        guard !isHeld, held != nil else { return }
        try? await Task.sleep(nanoseconds: 1_200_000_000)
        if !Task.isCancelled { withAnimation(still ? .easeInOut(duration: 0.15) : Animation.page) { held = nil } }
      }
    }
  }

  private func said(_ spot: YearsBit.Spot) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      if held != nil { Text(spot.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main) }
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        Text(spot.value.isEmpty ? " " : spot.value)
          .font(.system(size: large, weight: .heavy))
          .tracking(-2)
          .monospacedDigit()
          .foregroundStyle(Glow.words)
          .contentTransition(still ? .identity : .numericText())
        Text(spot.unit).font(.headline).foregroundStyle(Ink.soft)
      }
      .lineLimit(1)
      .minimumScaleFactor(0.4)
      Text(spot.detail).font(.subheadline).foregroundStyle(Ink.soft).contentTransition(.opacity)
    }
    .fixedSize(horizontal: false, vertical: true)
    .animation(still ? nil : Animation.small, value: at)
    .padding(.horizontal, 4)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue("\(spot.label): \(spot.value) \(spot.unit), \(spot.detail)")
    .accessibilityAdjustableAction { way in
      isHeld = false
      held = sums.step(from: at, on: way == .increment)
    }
  }

  private func chart(_ spot: YearsBit.Spot) -> some View {
    let sums = sums, x = CGFloat(sums.x(at)), up = spot.a ?? spot.b, shown = drawn || still
    return ZStack(alignment: .topLeading) {
      YearsLine(parts: part.items.map(\.b), isShade: false)
        .stroke(Ink.soft, style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round, dash: [1, 6]))
        .opacity(shown ? 0.75 : 0)
      YearsLine(parts: part.items.map(\.a), isShade: true)
        .fill(LinearGradient(colors: [Glow.hex(0xffab52).opacity(0.5), Glow.hex(0xffab52).opacity(0)], startPoint: .top, endPoint: .bottom))
        .opacity(shown ? 1 : 0)
      YearsLine(parts: part.items.map(\.a), isShade: false)
        .trim(from: 0, to: shown ? 1 : 0)
        .stroke(yearInk, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
      Rectangle().fill(Ink.soft).opacity(0.5).frame(width: 1, height: Self.tall).offset(x: x - 0.5)
      if let up {
        Circle()
          .fill(Color.white)
          .overlay { Circle().strokeBorder(spot.a == nil ? Glow.hex(0x7f869d) : yearInk, lineWidth: 4) }
          .frame(width: 19, height: 19)
          .scaleEffect(isHeld ? 1.25 : shown ? 1 : 0.2)
          .offset(x: x - 9.5, y: CGFloat(sums.y(up)) - 9.5)
          .opacity(shown ? 1 : 0)
      }
    }
    .animation(still ? nil : Animation.small, value: isHeld)
    .id(part.choose.on)
    .transition(.opacity)
    .frame(height: Self.tall)
    .contentShape(Rectangle())
    .modifier(Slid { x in
      if let x {
        if !isHeld { isHeld = true }
        let now = sums.near(Double(x))
        if held != now { held = now }
      } else { isHeld = false }
    })
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .padding(.horizontal, -Room.side)
    .padding(.top, 6)
    .firstSeen { withAnimation(still ? nil : .easeOut(duration: 1)) { drawn = true } }
    .accessibilityHidden(true)
  }

  private var ticks: some View {
    ZStack(alignment: .topLeading) {
      Color.clear.frame(height: 18)
      ForEach(part.ticks.indices, id: \.self) { n in
        Text(part.ticks[n].label).font(.caption).foregroundStyle(Ink.soft).fixedSize().offset(x: max(4, CGFloat(part.ticks[n].at) * wide - Room.side))
      }
    }
    .padding(.top, 6)
    .accessibilityHidden(true)
  }
}

/// A year’s line as far as it goes, or what’s under it.
private struct YearsLine: Shape {
  let parts: [Double?]
  let isShade: Bool

  func path(in rect: CGRect) -> Path {
    let sums = YearsSums(count: parts.count, width: Double(rect.width), height: Double(rect.height))
    let all: [CGPoint] = parts.enumerated().compactMap { at, part in part.map { CGPoint(x: rect.minX + CGFloat(sums.x(at)), y: rect.minY + CGFloat(sums.y($0))) } }
    var path = Path()
    guard let first = all.first, let last = all.last, all.count > 1 else { return path }
    path.addLines(all)
    if isShade {
      path.addLine(to: CGPoint(x: last.x, y: rect.maxY))
      path.addLine(to: CGPoint(x: first.x, y: rect.maxY))
      path.closeSubpath()
    }
    return path
  }
}

// MARK: - The best at each length

/// Their best at each length as a curve to slide along. The one that’s held is said over it, and is opened from under it.
struct DoneEfforts: View {
  let part: EffortsBit
  let id: String
  @State private var held: Int?
  @State private var isHeld = false
  @State private var wide: CGFloat = 330
  @State private var drawn = false
  @State private var bubble: CGFloat = 80
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  private static let tall: CGFloat = 176, over: CGFloat = 52, aside: CGFloat = 14
  private static let ink = Glow.hex(0xea5148)
  private var at: Int { min(max(0, held ?? part.on), part.items.count - 1) }
  private func x(_ at: Int) -> CGFloat { Self.aside + (wide - Self.aside * 2) * CGFloat(part.items[at].at) }
  private func y(_ at: Int) -> CGFloat { Self.over + (Self.tall - Self.over - 14) * CGFloat(1 - part.items[at].part) }

  var body: some View {
    if !part.items.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        head
        VStack(spacing: 0) {
          curve
          if type.isAccessibilitySize { EmptyView() } else { names }
          opened
        }
        .padding(.horizontal, Room.card)
        .padding(.top, 14)
        .card()
      }
      .padding(.top, 10)
      .sensoryFeedback(.selection, trigger: at) { _, _ in isHeld }
      .onChange(of: part.items) { _, _ in held = nil }
    }
  }

  private var head: some View {
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    return laid {
      PartTitle(title: part.title).frame(maxWidth: .infinity, alignment: .leading)
      Menu {
        ForEach(part.choose.items) { item in
          Button { native.press(id, value: item.id) } label: { if item.id == part.choose.on { Label(item.label, systemImage: "checkmark") } else { Text(item.label) } }
        }
      } label: {
        HStack(spacing: 4) {
          Text(part.detail).font(.subheadline)
          Image(systemName: "chevron.up.chevron.down").font(.caption2.weight(.semibold))
        }
        .foregroundStyle(Ink.soft)
        .frame(minHeight: 44)
        .padding(.horizontal, 4)
        .contentShape(Rectangle())
      }
      .accessibilityLabel(part.choose.label)
      .accessibilityValue(part.detail)
    }
  }

  private var curve: some View {
    let spot = part.items[at], shown = drawn || still
    return ZStack(alignment: .topLeading) {
      EffortsLine(places: part.items.indices.map { CGPoint(x: x($0), y: y($0)) })
        .trim(from: 0, to: shown ? 1 : 0)
        .stroke(Self.ink, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
      ForEach(part.items.indices, id: \.self) { n in
        let isFresh = part.items[n].fresh == true, size: CGFloat = n == at ? 19 : 13
        Circle()
          .fill(isFresh ? yearInk : Color.white)
          .overlay { Circle().strokeBorder(isFresh ? Color.white : Self.ink, lineWidth: 3) }
          .frame(width: size, height: size)
          .offset(x: x(n) - size / 2, y: y(n) - size / 2)
          .opacity(shown ? 1 : 0)
      }
      Text(spot.value)
        .font(.subheadline.weight(.bold))
        .monospacedDigit()
        .contentTransition(still ? .identity : .numericText())
        .foregroundStyle(Glow.onAccent)
        .padding(.horizontal, 11)
        .padding(.vertical, 6)
        .background(Glow.accent, in: Capsule())
        .fixedSize()
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { bubble = $0 }
        .offset(x: min(max(0, x(at) - bubble / 2), max(0, wide - bubble)), y: max(0, y(at) - 48))
        .opacity(shown ? 1 : 0)
    }
    .animation(still ? nil : Animation.small, value: at)
    .frame(maxWidth: .infinity, alignment: .leading)
    .frame(height: Self.tall)
    .contentShape(Rectangle())
    .onTapGesture(coordinateSpace: .local) { held = near($0.x) }
    .modifier(Slid { x in
      if let x {
        if !isHeld { isHeld = true }
        let now = near(x)
        if held != now { held = now }
      } else { isHeld = false }
    })
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .firstSeen { withAnimation(still ? nil : .easeOut(duration: 0.9)) { drawn = true } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue(spot.says)
    .accessibilityAdjustableAction { way in held = min(part.items.count - 1, max(0, at + (way == .increment ? 1 : -1))) }
  }

  private func near(_ x: CGFloat) -> Int { SpreadSums.near(Double(x), part.items.indices.map { Double(self.x($0)) }) }

  private var names: some View {
    let spots = SpreadSums.of(part.items.indices.map { Double(x($0)) }, gap: 46, from: 14, to: Double(wide) - 14)
    return ZStack(alignment: .topLeading) {
      Color.clear.frame(height: 20)
      ForEach(part.items.indices, id: \.self) { n in
        Text(part.items[n].label)
          .font(.caption.weight(n == at ? .bold : .regular))
          .foregroundStyle(n == at ? Ink.main : Ink.soft)
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .frame(width: 46)
          .offset(x: CGFloat(spots[n]) - 23)
      }
    }
    .accessibilityHidden(true)
  }

  private var opened: some View {
    let spot = part.items[at]
    return Button { native.open(spot.href) } label: {
      HStack(spacing: 10) {
        Text(spot.says).font(.subheadline).foregroundStyle(Ink.main).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
        Glyph("next", size: 15).foregroundStyle(Ink.soft)
      }
      .frame(minHeight: 48)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .padding(.top, 4)
    .overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5) }
    .padding(.top, 8)
    .accessibilityHint("Opens it")
  }
}

/// Through each of them, easing from one to the next and never past either.
private struct EffortsLine: Shape {
  let places: [CGPoint]

  func path(in rect: CGRect) -> Path {
    var path = Path()
    guard let first = places.first else { return path }
    path.move(to: first)
    for (a, b) in zip(places, places.dropFirst()) {
      let middle: CGFloat = (a.x + b.x) / 2
      path.addCurve(to: b, control1: CGPoint(x: middle, y: a.y), control2: CGPoint(x: middle, y: b.y))
    }
    return path
  }
}

// MARK: - Every day

/// Every day of some weeks, a square each. Slid along or pressed, one says what it was.
struct DoneSquares: View {
  let part: SquaresBit
  @State private var week: Int?
  @State private var day = 0
  @State private var wide: CGFloat = 330
  @Environment(\.accessibilityReduceMotion) private var still

  private static let gap: CGFloat = 3
  private var each: CGFloat { max(4, (wide + Self.gap) / CGFloat(max(1, part.weeks.count))) }
  private var picked: SquaresBit.Day? {
    guard let week, part.weeks.indices.contains(week), let last = part.weeks[week].indices.last else { return nil }
    return part.weeks[week][min(day, last)]
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      PartTitle(title: part.title)
      VStack(alignment: .leading, spacing: 10) {
        Text(picked?.says ?? part.detail)
          .font(.subheadline)
          .foregroundStyle(picked == nil ? Ink.soft : Ink.main)
          .fixedSize(horizontal: false, vertical: true)
          .contentTransition(.opacity)
          .animation(still ? nil : Animation.small, value: picked)
        squares
        names
      }
      .padding(Room.card)
      .frame(maxWidth: .infinity, alignment: .leading)
      .card()
    }
    .padding(.top, 10)
    .sensoryFeedback(.selection, trigger: "\(week ?? -1) \(day)") { _, _ in week != nil }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue(picked?.says ?? "")
    .accessibilityAdjustableAction { way in step(way == .increment ? 1 : -1) }
  }

  private var squares: some View {
    Canvas { draw, _ in
      let side: CGFloat = each - Self.gap
      for (w, days) in part.weeks.enumerated() {
        for (d, one) in days.enumerated() {
          let box = CGRect(x: CGFloat(w) * each, y: CGFloat(d) * each, width: side, height: side), path = Path(roundedRect: box, cornerRadius: side * 0.28)
          draw.fill(path, with: .color(one.level > 0 ? Glow.zone(one.level) : Color.gray.opacity(0.2)))
          if week == w, day == d { draw.stroke(Path(roundedRect: box.insetBy(dx: -1.5, dy: -1.5), cornerRadius: side * 0.34), with: .color(.primary), lineWidth: 2) }
        }
      }
    }
    .frame(maxWidth: .infinity)
    .frame(height: each * 7)
    .contentShape(Rectangle())
    .onTapGesture(coordinateSpace: .local) { spot in
      let w = min(part.weeks.count - 1, max(0, Int(spot.x / each))), d = min(6, max(0, Int(spot.y / each)))
      if week == w, day == d { week = nil } else { pick(w, d) }
    }
    .modifier(Slid { x in
      guard let x else { return }
      pick(min(part.weeks.count - 1, max(0, Int(x / each))), day)
    })
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
  }

  private var names: some View {
    ZStack(alignment: .topLeading) {
      Color.clear.frame(height: 16)
      ForEach(part.ticks.indices, id: \.self) { n in
        if !part.ticks[n].isEmpty { Text(part.ticks[n]).font(.caption).foregroundStyle(Ink.soft).fixedSize().offset(x: min(CGFloat(n) * each, wide - 28)) }
      }
    }
  }

  private func pick(_ w: Int, _ d: Int) {
    guard part.weeks.indices.contains(w) else { return }
    let to = min(d, max(0, part.weeks[w].count - 1))
    if week != w { week = w }
    if day != to { day = to }
  }
  private func step(_ by: Int) {
    let all = part.weeks.reduce(0) { $0 + $1.count }, now = week.map { $0 * 7 + day } ?? all - 1, to = min(all - 1, max(0, now + (week == nil ? 0 : by)))
    pick(to / 7, to % 7)
  }
}
