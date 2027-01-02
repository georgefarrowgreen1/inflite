import SwiftUI

/// A part of the rebuilt pages, drawn: a picture with its figures and words, or what’s under one. `id` is the part’s, for what’s pressed.
struct DeepMoreView: View {
  let part: DeepMore
  let id: String

  var body: some View {
    switch part {
    case .chart(let p): LensChart(p, id: id)
    case .say(let p): DeepSayView(part: p)
    case .facts(let p): DeepFactsView(part: p)
    case .split(let p): DeepSplitView(part: p)
    case .days(let p): DeepDaysView(part: p, id: id)
    case .bests(let p): DeepBestsView(part: p)
    case .table(let p): DeepTableView(part: p)
    case .month(let p): DeepMonthView(part: p, id: id)
    case .write(let p): DeepWriteView(part: p, id: id)
    case .world(let p): WorldView(part: p)
    case .joined(let p): JoinedRows(part: p)
    // (each is the whole of its page, which draws it: AskOnePage and ListPage)
    case .ask(let p): AskOneView(part: p, id: id)
    case .rows(let p): LongRows(part: p, id: id)
    case .tray(let p): SendTray(part: p, id: id, isOpen: p.open == true)
    }
  }
}

/// What it means, in a sentence, and what to do about it.
struct DeepSayView: View {
  let part: DeepSayPart

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      if part.small == true {
        VStack(alignment: .leading, spacing: 3) {
          Text(part.title).font(.headline).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader)
          if let text = part.text { Text(text).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, FitsRoom.side)
      } else { FitsSay(title: part.title, text: part.text) }
      if let acts = part.acts, !acts.isEmpty { ActsRow(acts: acts).padding(.horizontal, FitsRoom.side).environment(\.actsAreFlat, true) }
    }
  }
}

/// How something was shared: one bar in as many colours, and what each is. With one, it’s how far along that is.
struct DeepSplitView: View {
  let part: DeepSplitPart
  @Environment(\.colorScheme) private var scheme
  @Environment(\.dynamicTypeSize) private var type

  /// How far along something is, under what says so already.
  private var isBare: Bool { part.items.count == 1 && part.title == nil && part.text == nil }
  private var all: Double { part.items.reduce(0) { $0 + max(0, $1.part) } }

  var body: some View {
    VStack(alignment: .leading, spacing: 9) {
      if part.title != nil || part.end != nil { head }
      if isBare { bar.accessibilityElement().accessibilityLabel(part.items.map { "\($0.value) \($0.label)" }.joined(separator: ", ")) } else {
        bar.accessibilityHidden(true)
        words
      }
      if let text = part.text { Text(text).font(.subheadline).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).padding(.top, 2) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
  }

  private var head: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Text(part.title ?? "").font(.callout.weight(.semibold)).foregroundStyle(Ink.main).frame(maxWidth: .infinity, alignment: .leading).accessibilityAddTraits(.isHeader)
      if let end = part.end { Text(end).font(.callout).monospacedDigit().foregroundStyle(Ink.soft) }
    }
  }
  private var bar: some View {
    let items = part.items.filter { $0.part > 0 }, rest = max(0, 1 - all), gaps = Double(max(0, items.count - 1 + (rest > 0.005 ? 1 : 0))) * 4
    return GeometryReader { room in
      let wide = max(0, Double(room.size.width) - gaps), whole = max(1, all)
      HStack(spacing: 4) {
        ForEach(items) { item in RoundedRectangle(cornerRadius: 5, style: .continuous).fill(LensInk.of(item.ink, scheme)).frame(width: CGFloat(max(2, wide * item.part / whole))) }
        if rest > 0.005 { RoundedRectangle(cornerRadius: 5, style: .continuous).fill(FitsInk.ghost) }
      }
    }
    .frame(height: part.items.count == 1 ? 10 : 14)
  }
  /// Beside each other where there’s room for them all, and under each other where there isn’t.
  @ViewBuilder private var words: some View {
    if type.isAccessibilitySize { under } else {
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 10) {
          ForEach(part.items) { item in
            if item.id != part.items.first?.id { Spacer(minLength: 0) }
            one(item).lineLimit(1).fixedSize()
          }
        }
        under
      }
    }
  }
  private var under: some View {
    VStack(alignment: .leading, spacing: 6) {
      ForEach(part.items) { item in
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Circle().fill(LensInk.of(item.ink, scheme)).frame(width: 9, height: 9)
          one(item)
        }
      }
    }
  }
  private func one(_ item: DeepSplitPart.Item) -> some View {
    let value: Text = Text(item.value).font(.subheadline.weight(.bold)).foregroundStyle(Ink.main), label: Text = Text("  \(item.label)").font(.subheadline).foregroundStyle(Ink.soft)
    return (value + label).monospacedDigit().accessibilityLabel("\(item.value), \(item.label)")
  }
}

/// Figures side by side, each with what it is and, where it says more, a mark for each time or a bar.
struct DeepFactsView: View {
  let part: DeepFactsPart
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let many = type.isAccessibilitySize ? 1 : max(1, min(3, part.across ?? 2))
    let across = Array(repeating: GridItem(.flexible(), spacing: 12, alignment: .topLeading), count: many)
    LazyVGrid(columns: across, alignment: .leading, spacing: 20) { ForEach(part.items) { DeepFact(item: $0) } }.padding(.horizontal, FitsRoom.side)
  }
}

private struct DeepFact: View {
  let item: DeepFactsPart.Item
  @ScaledMetric(relativeTo: .title2) private var size: CGFloat = 25
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme

  private var isPressed: Bool { item.href != nil || item.press != nil }

  var body: some View {
    if isPressed {
      Button { native.go(item.href, item.press) } label: { inside }.buttonStyle(Pressing()).accessibilityLabel(item.said ?? "\(item.value) \(item.label)").grows(item.href, corner: 14)
    } else { inside.accessibilityElement(children: .ignore).accessibilityLabel(item.said ?? [item.value, item.label, item.text].compactMap { $0 }.joined(separator: " ")) }
  }

  private var inside: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(item.value).font(.system(size: size, weight: .bold)).tracking(-0.6).monospacedDigit().foregroundStyle(Ink.main)
      HStack(spacing: 6) {
        if let ink = item.ink { Circle().fill(LensInk.of(ink, scheme)).frame(width: 10, height: 10) }
        Text(item.label).font(.subheadline).foregroundStyle(Ink.soft)
        if isPressed { Glyph("next", size: 11).foregroundStyle(Ink.soft) }
      }
      if let marks = item.marks, !marks.isEmpty { DeepMarks(marks: Array(marks)).padding(.top, 9) }
      if let part = item.part { DeepBar(part: part).padding(.top, 10) }
      if let text = item.text { Text(text).font(.subheadline).foregroundStyle(Ink.soft).padding(.top, item.marks == nil && item.part == nil ? 0 : 6) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, minHeight: 44, alignment: .topLeading)
    .contentShape(Rectangle())
  }
}

private struct DeepBar: View {
  let part: Double
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    GeometryReader { room in
      ZStack(alignment: .leading) {
        Capsule().fill(FitsInk.ghost)
        Capsule().fill(LensInk.of(1, scheme)).frame(width: max(8, room.size.width * CGFloat(RoomsSums.within(part))))
      }
    }
    .frame(height: 8)
    .frame(maxWidth: 188)
  }
}

/// A square for each time: whole as planned, paler if it was less, and only its edge if it was missed.
private struct DeepMarks: View {
  let marks: [Character]
  @Environment(\.colorScheme) private var scheme
  private let across = 12

  var body: some View {
    let rows = (marks.count + across - 1) / across
    Canvas { context, size in
      let pitch = size.width / (CGFloat(across) - 0.25), box = pitch * 0.75, gold = LensInk.of(1, scheme)
      for (i, mark) in marks.enumerated() {
        let spot = CGRect(x: CGFloat(i % across) * pitch, y: CGFloat(i / across) * pitch, width: box, height: box)
        if mark == "m" {
          context.stroke(Path(roundedRect: spot.insetBy(dx: 0.8, dy: 0.8), cornerRadius: box * 0.25), with: .color(LensInk.of(nil, scheme)), lineWidth: 1.4)
        } else { context.fill(Path(roundedRect: spot, cornerRadius: box * 0.29), with: .color(mark == "l" ? gold.opacity(0.38) : gold)) }
      }
    }
    .aspectRatio((CGFloat(across) - 0.25) / (CGFloat(rows) - 0.25), contentMode: .fit)
    .frame(maxWidth: 188, alignment: .leading)
    .accessibilityHidden(true)
  }
}

/// The days to choose from, in one piece of glass.
struct DeepDaysView: View {
  let part: DeepDaysPart
  let id: String
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still
  @Namespace private var space
  @ScaledMetric(relativeTo: .body) private var number: CGFloat = 18

  var body: some View {
    HStack(spacing: 0) { ForEach(part.items) { day in one(day) } }
      .padding(4)
      .glass(31)
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
      .sensoryFeedback(.selection, trigger: part.on)
      .animation(still ? nil : Animation.small, value: part.on)
      .accessibilityElement(children: .contain)
  }

  private func one(_ day: DeepDaysPart.Item) -> some View {
    let isOn = day.id == part.on
    return Button { if !isOn { native.press(id, value: day.id) } } label: {
      VStack(spacing: 1) {
        Text(day.short).font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft)
        Text(day.n).font(.system(size: number, weight: isOn ? .bold : .medium)).tracking(-0.3).monospacedDigit().foregroundStyle(Ink.main)
      }
      .opacity(day.off == true ? 0.4 : 1)
      .frame(maxWidth: .infinity, minHeight: 54)
      .background {
        if isOn { RoundedRectangle(cornerRadius: 27, style: .continuous).fill(scheme == .dark ? Color.white.opacity(0.18) : Color.white).shadow(color: .black.opacity(scheme == .dark ? 0 : 0.08), radius: 4.5, y: 2).matchedGeometryEffect(id: "day", in: space) }
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .disabled(day.off == true)
    .accessibilityLabel(day.said)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

/// A best at each length, each opening to what it’s been.
struct DeepBestsView: View {
  let part: DeepBestsPart

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let title = part.title { Text(title).font(.headline).foregroundStyle(Ink.main).padding(.horizontal, FitsRoom.side).accessibilityAddTraits(.isHeader) }
      VStack(spacing: 0) {
        ForEach(part.rows) { row in
          if row.id != part.rows.first?.id { RowLine(lead: 0) }
          DeepBestRow(row: row)
        }
      }
      .padding(.horizontal, FitsRoom.side - Room.card)
    }
  }
}

private struct DeepBestRow: View {
  let row: DeepBestsPart.One
  @State private var isOpen = false
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  private var folds: Bool { !row.was.isEmpty }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Button { if folds { withAnimation(still ? nil : Animation.small) { isOpen.toggle() } } else { native.go(row.href, nil) } } label: { top }
        .buttonStyle(Pressing(small: 0.98))
        .disabled(!folds && row.href == nil)
        .accessibilityLabel("\(row.label). \(row.value), \(row.day)\(row.fresh == true ? ". New" : "")")
        .accessibilityValue(folds ? (isOpen ? "Open" : "Shut") : "")
      if isOpen {
        VStack(alignment: .leading, spacing: 0) {
          if row.href != nil { was(row.value, row.day, row.href) }
          ForEach(row.was) { its in was(its.value, its.text, its.href) }
        }
        .padding(.bottom, 8)
        .transition(still ? .opacity : .opacity.combined(with: .move(edge: .top)))
      }
    }
    .padding(.horizontal, Room.card)
    .clipped()
  }

  private var top: some View {
    HStack(spacing: 12) {
      VStack(alignment: .leading, spacing: 2) {
        Text(row.label).font(.body.weight(.semibold)).foregroundStyle(Ink.main)
        HStack(spacing: 6) {
          if row.fresh == true { Circle().fill(LensInk.of(1, scheme)).frame(width: 8, height: 8) }
          Text(row.fresh == true ? "New, \(row.day)" : row.day).font(.subheadline).foregroundStyle(Ink.soft)
        }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      if let line = row.line, line.count > 1 { DeepSpark(line: line).frame(width: 56, height: 24) }
      Text(row.value).font(.body.weight(.bold)).monospacedDigit().foregroundStyle(Ink.main)
      if folds { Glyph("down", size: 13).foregroundStyle(Ink.soft).rotationEffect(.degrees(isOpen ? 180 : 0)) } else if row.href != nil { Glyph("next", size: 13).foregroundStyle(Ink.soft) }
    }
    .frame(minHeight: 60)
    .contentShape(Rectangle())
  }
  private func was(_ value: String, _ text: String, _ href: String?) -> some View {
    Button { native.go(href, nil) } label: {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        Text(value).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main).frame(minWidth: 62, alignment: .leading)
        Text(text).font(.subheadline).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
        if href != nil { Glyph("next", size: 12).foregroundStyle(Ink.soft) }
      }
      .frame(minHeight: 44)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.98))
    .disabled(href == nil)
  }
}

private struct DeepSpark: View {
  let line: [Double]
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    Canvas { context, size in
      let wide = Double(size.width) - 8, tall = Double(size.height) - 8, last = Double(max(1, line.count - 1))
      let all: [LensRoom.Spot] = line.enumerated().map { i, v in LensRoom.Spot(4 + Double(i) / last * wide, 4 + (1 - RoomsSums.within(v)) * tall) }
      context.stroke(Path(bent: all), with: .color(LensInk.of(nil, scheme)), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
      if let end = all.last { context.fill(Path(ellipseIn: CGRect(x: end.x - 3.5, y: end.y - 3.5, width: 7, height: 7)), with: .color(LensInk.of(1, scheme))) }
    }
    .accessibilityHidden(true)
  }
}

/// Each part of a picture as a row, and the one that’s picked stands out. Pressed, the lens goes to it.
struct DeepTableView: View {
  let part: DeepTablePart
  @Environment(LensHand.self) private var hand: LensHand?
  @Environment(\.dynamicTypeSize) private var type
  @ScaledMetric(relativeTo: .body) private var wide: CGFloat = 74

  var body: some View {
    VStack(spacing: 0) {
      if let head = part.head, !type.isAccessibilitySize {
        HStack(spacing: 8) {
          Spacer(minLength: 0)
          ForEach(head.indices, id: \.self) { n in Text(head[n]).font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft).frame(width: wide, alignment: .trailing) }
        }
        .accessibilityHidden(true)
      }
      ForEach(part.rows) { row in
        if row.id != part.rows.first?.id { Rectangle().fill(Ink.line).frame(height: 0.5) }
        DeepTableRow(row: row, wide: wide, isOn: row.stop.map { hand?.at.values.contains($0) == true } ?? false) { if let stop = row.stop { hand?.goes(to: stop) } }
      }
    }
    .padding(.horizontal, FitsRoom.side)
  }
}

private struct DeepTableRow: View {
  let row: DeepTablePart.One
  let wide: CGFloat
  let isOn: Bool
  let does: () -> Void
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    Button(action: does) {
      let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(spacing: 8))
      laid {
        Text(row.label).frame(maxWidth: .infinity, alignment: .leading)
        ForEach(row.cells.indices, id: \.self) { n in cell(row.cells[n]) }
      }
      .font(.body.weight(isOn ? .bold : .regular))
      .foregroundStyle(Ink.main)
      .frame(minHeight: 44)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .disabled(row.stop == nil)
    .accessibilityLabel(row.said)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
  private func cell(_ cell: DeepTablePart.Cell) -> some View {
    HStack(spacing: 7) {
      if let ink = cell.ink { Circle().fill(LensInk.of(ink, scheme, lit: isOn ? 1 : 0.1)).frame(width: 8, height: 8) }
      Text(cell.value).monospacedDigit().lineLimit(1).fixedSize()
    }
    .frame(minWidth: type.isAccessibilitySize ? nil : wide, alignment: type.isAccessibilitySize ? .leading : .trailing)
  }
}
