import SwiftUI

/// What’s waiting for a yes: each thing as it is now and as it would be, with a switch, and under them the day they’d make.
struct NearYesView: View {
  let part: NearYesPart

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(part.items) { item in
        NearYesRow(item: item)
        if item.id != part.items.last?.id { Rectangle().fill(Ink.line).frame(height: 1).padding(.leading, FitsRoom.side + 98) }
      }
      if let day = part.day { NearYesDay(day: day).padding(.top, 22) }
    }
  }
}

/// One of them. The switch is pressed here and told to the page, which says it all again with that one in or out.
private struct NearYesRow: View {
  let item: NearYesPart.Item
  /// Which way it was turned, until the page has said so.
  @State private var mine: Bool?
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  private var isOn: Bool { mine ?? item.on }

  var body: some View {
    Toggle(isOn: Binding(get: { isOn }, set: { on in
      mine = on
      native.press(item.id, value: on ? "on" : "off")
    })) {
      if type.isAccessibilitySize { words } else {
        HStack(alignment: .top, spacing: 14) {
          lead.frame(width: 84).padding(.top, 4)
          words
        }
      }
    }
    .tint(Glow.turned)
    .disabled(item.off == true)
    .padding(.vertical, 16)
    .padding(.horizontal, FitsRoom.side)
    .frame(minHeight: 76)
    .onChange(of: item.on) { mine = nil }
    .task(id: mine) {
      // (it couldn’t be, and the page never said otherwise)
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
    .accessibilityIdentifier("near-yes-\(item.id)")
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(item.title).font(.body.weight(.semibold)).foregroundStyle(Ink.main)
      ForEach(item.lines.indices, id: \.self) { n in Text(item.lines[n]).font(.subheadline).foregroundStyle(Ink.main) }
      if let under = item.under { Text(under).font(.subheadline).foregroundStyle(Ink.soft) }
      if let bad = item.bad { Label(bad, systemImage: "exclamationmark.triangle.fill").font(.subheadline.weight(.medium)).foregroundStyle(Glow.words).labelStyle(NearHeed()) }
    }
    .monospacedDigit()
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .opacity(isOn ? 1 : 0.55)
  }

  @ViewBuilder private var lead: some View {
    if item.was != nil || item.will != nil {
      NearMoves(was: item.was, will: item.will, isOn: isOn)
    } else if let glyph = item.glyph {
      Glyph(glyph, size: 24).foregroundStyle(Glow.words).frame(width: 52, height: 52).background(Ink.fill, in: Circle()).accessibilityHidden(true)
    }
  }
}

private struct NearHeed: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 5) {
      configuration.icon.imageScale(.small)
      configuration.title
    }
  }
}

/// Its day twice, small: where it is, in dashes, and where it’d be.
private struct NearMoves: View {
  let was: [Double]?
  let will: [Double]?
  let isOn: Bool

  var body: some View {
    VStack(spacing: 5) {
      if let was { track(was, isNow: false) }
      if was != nil, will != nil { Image(systemName: "arrow.down").font(.caption2.weight(.bold)).foregroundStyle(Ink.soft) }
      if let will { track(will, isNow: true) }
    }
    .accessibilityHidden(true)
  }

  private func track(_ span: [Double], isNow: Bool) -> some View {
    GeometryReader { room in
      let wide: CGFloat = room.size.width
      let from: CGFloat = wide * CGFloat(span.first ?? 0), to: CGFloat = wide * CGFloat(span.last ?? 1)
      let shape = RoundedRectangle(cornerRadius: 5, style: .continuous)
      ZStack(alignment: .leading) {
        Capsule().fill(Ink.fill).frame(height: 4)
        Group {
          if isNow { shape.fill(isOn ? AnyShapeStyle(Glow.gold) : AnyShapeStyle(Ink.line)) } else { shape.strokeBorder(Ink.soft, style: StrokeStyle(lineWidth: 1.5, dash: [3, 2.5])) }
        }
        .frame(width: max(8, to - from), height: 18)
        .offset(x: min(from, wide - 8))
      }
      .frame(height: 18)
    }
    .frame(height: 18)
  }
}

/// The day they’d make, from one side of the phone to the other: what’s there stays, what’s moved is where it’d be and, in dashes, where it was. A finger along it says what each is.
private struct NearYesDay: View {
  let day: NearYesPart.Day
  @State private var at: Int?
  @State private var isHeld = false
  @State private var wide: CGFloat = 393
  @Environment(\.accessibilityReduceMotion) private var still

  private var spans: [(from: Double, to: Double)] { day.blocks.map { (from: $0.from, to: $0.to) } }
  private var near: Int { min(day.blocks.count - 1, at ?? day.blocks.firstIndex { $0.as == .will } ?? 0) }

  var body: some View {
    let one = day.blocks[max(0, near)]
    VStack(alignment: .leading, spacing: 10) {
      VStack(alignment: .leading, spacing: 2) {
        Text(day.title).font(.title3.weight(.bold)).foregroundStyle(Ink.main)
        Text("\(one.title), \(one.as == .was ? "no longer " : "")\(one.time)").font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft).lineLimit(2).contentTransition(.opacity)
      }
      .padding(.horizontal, FitsRoom.side)
      strip
      NearTicks(ticks: day.ticks.map { NearWarnPart.Tick(at: $0.at, label: $0.label) })
    }
    .contentShape(Rectangle())
    .onTapGesture(coordinateSpace: .local) { spot in goes(spot.x) }
    .modifier(Slid { x in
      isHeld = x != nil
      if let x { goes(x) }
    })
    .fitsKeeps("near:yes:day")
    .sensoryFeedback(.selection, trigger: near) { _, _ in isHeld }
    .onChange(of: day) { at = nil }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(day.title)
    .accessibilityValue("\(one.title), \(one.as == .was ? "no longer " : "")\(one.time)")
    .accessibilityHint(day.says)
    .accessibilityAdjustableAction { way in
      let to = near + (way == .increment ? 1 : -1)
      if day.blocks.indices.contains(to) { at = to }
    }
    .accessibilityIdentifier("near-yes-day")
  }

  private func goes(_ x: CGFloat) { at = NearSums.at(NearSums.part(Double(x + Room.side), of: Double(wide)), spans) }

  private var strip: some View {
    let solid: [Int] = day.blocks.indices.filter { day.blocks[$0].as != .was }
    let lanes = NearSums.lanes(solid.map { spans[$0] })
    let tall: CGFloat = lanes.count == 1 ? 84 : CGFloat(lanes.count) * 58
    return ZStack(alignment: .topLeading) {
      Canvas { context, size in
        for tick in day.ticks {
          let x: CGFloat = size.width * CGFloat(tick.at)
          context.fill(Path(CGRect(x: x, y: 0, width: 1, height: size.height)), with: .style(Ink.line))
        }
      }
      ForEach(day.blocks.indices.filter { day.blocks[$0].as == .was }, id: \.self) { n in block(n, top: 0, tall: tall) }
      ForEach(Array(solid.enumerated()), id: \.element) { k, n in
        let each: CGFloat = tall / CGFloat(lanes.count)
        block(n, top: each * CGFloat(lanes.of[k]), tall: each)
      }
    }
    .frame(height: tall)
    .frame(maxWidth: .infinity)
    .background(Ink.fill)
    .background(GeometryReader { room in Color.clear.onAppear { wide = room.size.width }.onChange(of: room.size.width) { _, now in wide = now } })
    .padding(.horizontal, -Room.side)
    .animation(still ? nil : Animation.page, value: day)
  }

  private func block(_ n: Int, top: CGFloat, tall: CGFloat) -> some View {
    let its = day.blocks[n]
    let from: CGFloat = wide * CGFloat(its.from), long: CGFloat = max(14, wide * CGFloat(its.to - its.from) - 2)
    let shape = RoundedRectangle(cornerRadius: 14, style: .continuous)
    return ZStack(alignment: .topLeading) {
      switch its.as {
      case .will: shape.fill(Glow.gold)
      case .there: shape.fill(Ink.line)
      case .was: shape.strokeBorder(Ink.soft, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
      }
      if its.as != .was, long > 46 {
        Text(its.title).font(.caption.weight(.semibold)).foregroundStyle(its.as == .will ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main)).lineLimit(3).padding(8).dynamicTypeSize(...DynamicTypeSize.xLarge)
      }
      if n == near { shape.strokeBorder(Ink.main, lineWidth: 2) }
    }
    .frame(width: long, height: tall - 8)
    .offset(x: min(from + 1, max(0, wide - long)), y: top + 4)
  }
}
