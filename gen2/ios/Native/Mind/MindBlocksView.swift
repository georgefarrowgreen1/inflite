import SwiftUI

/// One of the things an answer’s made of.
struct MindBlockView: View {
  let block: MindBlock
  /// It’s the last, and more’s still being written.
  var writing = false
  /// It’s what’s said of the thing under it, and stands out as a heading does.
  var leads = false
  @Environment(\.mindLooks) private var looks

  var body: some View {
    switch block.what {
    case .finds(let its): MindFindsView(finds: its)
    case .rows(let its): if looks == .before { MindRowsView(rows: its) } else { MindDayRows(rows: its) }
    case .keys(let its): MindKeysView(keys: its)
    case .blocks(let its, let says): if looks != .before, MindSaidSums.isGentle(its) { MindEasyView(pieces: its, says: says) } else { MindPiecesView(pieces: its, says: says) }
    case .figures(let its): MindFiguresView(figures: its)
    case .words(let its): MindPassageView(passage: its, writing: writing, leads: leads)
    default: MindBlockMore(block: block, writing: writing)
    }
  }
}

/// (in two, as one switch over them all is slow for the compiler to make sense of)
private struct MindBlockMore: View {
  let block: MindBlock
  let writing: Bool
  @Environment(\.mindLooks) private var looks

  var body: some View {
    switch block.what {
    case .list(let its): MindListView(list: its)
    case .table(let its): MindTableView(table: its)
    case .source(let its): if looks == .before { MindSourceView(source: its) } else { MindNoteView(source: its) }
    case .draft(let its): MindDraftView(draft: its, id: block.id)
    case .wrote(let its): MindWroteView(wrote: its, id: block.id, writing: writing)
    case .chips(let its): MindChipsView(acts: its)
    case .line(let its): MindTraceView(trace: its, isSmall: true).padding(.horizontal, Room.side)
    default: EmptyView()
    }
  }
}

/// Goes somewhere where there’s somewhere to go, and is only read otherwise.
private struct MindGoes<Inside: View>: View {
  let href: String?
  @ViewBuilder let inside: Inside
  @Environment(Native.self) private var native

  var body: some View {
    if let href {
      Button { native.open(href) } label: { inside.contentShape(Rectangle()) }
        .buttonStyle(Pressing(small: 0.98))
        .grows(href, corner: 20)
    } else { inside.accessibilityElement(children: .combine) }
  }
}

/// A little line between two things, from where their words begin.
private struct MindHair: View {
  var ink: Color = .white.opacity(0.13)
  @Environment(\.colorSchemeContrast) private var contrast
  var body: some View { (contrast == .increased ? Color.white.opacity(0.6) : ink).frame(height: 1).accessibilityHidden(true) }
}

// MARK: - What was found

private struct MindFindsView: View {
  let finds: [MindFind]
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      ForEach(Array(finds.enumerated()), id: \.element.id) { nth, find in
        MindGoes(href: find.href) { MindFindRow(find: find) }.modifier(MindArrives(nth: nth, apart: 0.1))
      }
    }
    .padding(.horizontal, Room.side)
    .animation(still ? .easeOut(duration: 0.2) : Animation.small, value: finds)
  }
}

private struct MindFindRow: View {
  let find: MindFind
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let isGoing = find.going == true
    HStack(alignment: .center, spacing: 12) {
      MindDisc(glyph: find.glyph, fill: isGoing ? MindInks.of(find.tone).opacity(0.5) : MindInks.of(find.tone))
      VStack(alignment: .leading, spacing: 2) {
        Text(find.title).font(.system(.body, weight: .semibold)).foregroundStyle(Ink.main)
        if let detail = find.detail, !detail.isEmpty { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .opacity(isGoing ? 0.62 : 1)
      Spacer(minLength: 0)
    }
    .mindShade()
    .padding(.vertical, 6)
    .frame(minHeight: 56)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
    .accessibilityValue(isGoing ? "Still going" : "")
  }
}

// MARK: - The day

private struct MindRowsView: View {
  let rows: [MindRow]
  @ScaledMetric(relativeTo: .body) private var clock: CGFloat = 58

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Array(rows.enumerated()), id: \.element.id) { nth, row in
        let lit = row.new == true, after = nth + 1 < rows.count && rows[nth + 1].new == true
        MindGoes(href: row.href) { MindRowView(row: row, clock: min(clock, 96)) }
          .overlay(alignment: .bottom) { if nth + 1 < rows.count { MindHair(ink: lit || after ? MindInks.sun.opacity(0.35) : .white.opacity(0.13)).padding(.leading, lit && after ? 0 : Room.side) } }
          .modifier(MindArrives(nth: nth, apart: 0.06))
      }
    }
  }
}

private struct MindRowView: View {
  let row: MindRow
  let clock: CGFloat
  @Environment(\.dynamicTypeSize) private var type

  private var lit: Bool { row.new == true }
  private var off: Bool { row.off == true }

  var body: some View {
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6)) : AnyLayout(HStackLayout(spacing: 12))
    laid {
      Text(row.time).font(.system(.body, weight: .semibold)).monospacedDigit().foregroundStyle(lit ? AnyShapeStyle(MindInks.sun) : AnyShapeStyle(Ink.soft)).lineLimit(1).minimumScaleFactor(0.7).frame(width: type.isAccessibilitySize ? nil : clock, alignment: .leading)
      VStack(alignment: .leading, spacing: 2) {
        Text(row.title).font(.system(.title3, weight: .semibold)).tracking(-0.2).foregroundStyle(Ink.main).strikethrough(off)
        if let detail = row.detail, !detail.isEmpty { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      if !type.isAccessibilitySize {
        Spacer(minLength: 0)
        mark
      }
    }
    .mindShade(!lit)
    .opacity(off ? 0.55 : 1)
    .padding(.horizontal, Room.side)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, minHeight: 76, alignment: .leading)
    .background { if lit { MindInks.sun.opacity(0.24).background(MindInks.shade.opacity(0.4)) } }
    .overlay(alignment: .leading) { if lit { MindInks.sun.frame(width: 4) } }
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
    .accessibilityValue(lit ? "New" : off ? "Would go" : "")
  }

  @ViewBuilder private var mark: some View {
    if let face = row.face { FaceView(face, size: 38) } else if let glyph = row.glyph { MindDisc(glyph: glyph, fill: lit ? Color.white : Color.white.opacity(0.2), ink: lit ? MindInks.dark : .white) }
  }
}

// MARK: - The day, on a page with the line

/// The day as a list, straight over the lake: when, what, and a little about it. What would go in has its time in gold, and nothing else is said of it: there’s no tick until it’s been done. One that’s the same as it was doesn’t move as others change.
private struct MindDayRows: View {
  let rows: [MindRow]
  /// They’ve come, so what joins them only fades in.
  @State private var isThere = false
  @ScaledMetric(relativeTo: .body) private var much: CGFloat = 100

  var body: some View {
    let clock = min(CGFloat(MindSaidSums.column(rows.map(\.time))) * much / 100, 150), lit = rows.first { $0.new == true }?.id
    VStack(spacing: 0) {
      ForEach(Array(rows.enumerated()), id: \.element.id) { nth, row in
        MindGoes(href: row.href) { MindDayRow(row: row, clock: clock).equatable() }
          .modifier(MindSpot(isFirst: row.id == lit))
          .modifier(MindArrives(nth: isThere ? 0 : nth, apart: 0.06, rises: isThere ? 0 : 16))
          .transition(.opacity)
      }
    }
    .onAppear { isThere = true }
  }
}

private struct MindDayRow: View, Equatable {
  let row: MindRow
  let clock: CGFloat
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.mindLooks) private var looks

  nonisolated static func == (a: MindDayRow, b: MindDayRow) -> Bool { a.row == b.row && a.clock == b.clock }

  private var lit: Bool { row.new == true }
  private var off: Bool { row.off == true }

  var body: some View {
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4)) : AnyLayout(HStackLayout(spacing: 0))
    laid {
      time.lineLimit(1).minimumScaleFactor(0.7).frame(width: type.isAccessibilitySize ? nil : clock, alignment: .leading)
      VStack(alignment: .leading, spacing: 1) {
        Text(row.title).font(.system(.body, weight: .bold)).tracking(-0.2).foregroundStyle(Color.white).strikethrough(off).contentTransition(.opacity)
        if let detail = row.detail, !detail.isEmpty { Text(detail).font(.subheadline).foregroundStyle(Color.white.opacity(0.9)).contentTransition(.opacity).transition(.opacity) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      if !type.isAccessibilitySize {
        Spacer(minLength: 0)
        if let face = row.face { FaceView(face, size: 40).padding(.leading, 12) }
      }
    }
    .mindShade()
    .opacity(off ? 0.55 : 1)
    .padding(.horizontal, Room.side)
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity, minHeight: 66, alignment: .leading)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
    .accessibilityValue(off ? "Would go" : lit && looks != .kept ? "New" : "")
  }

  @ViewBuilder private var time: some View {
    let its = Text(row.time).font(.system(.body, weight: .semibold)).contentTransition(.opacity)
    if lit { its.mindGilt() } else { its.foregroundStyle(Color.white) }
  }
}

/// Where the first thing that’s lit is on the page, for it to be kept in sight as they type (MindPage).
private struct MindSpot: ViewModifier {
  let isFirst: Bool
  @Environment(\.mindSpots) private var spots

  func body(content: Content) -> some View {
    content.onGeometryChange(for: CGFloat.self) { $0.frame(in: .named(MindPlace.page)).maxY } action: { now in if isFirst { spots?.lit = now } }
  }
}

/// A session with nothing hard in it: one low, quiet shape, with how long each part is under it. No colour in it says to go harder.
private struct MindEasyView: View {
  let pieces: [MindPiece]
  let says: String
  @State private var wide: CGFloat = 349

  var body: some View {
    let laid = MindSums.pieces(pieces.map(\.wide), wide: Double(wide), gap: 0), minutes = MindSaidSums.minutes(pieces.map(\.wide), says: says) ?? []
    VStack(alignment: .leading, spacing: 8) {
      MindLow()
        .fill(Color.white.opacity(0.38))
        .overlay(alignment: .topLeading) {
          ForEach(Array(laid.dropFirst().enumerated()), id: \.offset) { _, its in
            Capsule().fill(Color.white.opacity(0.7)).frame(width: 1.4, height: 16).offset(x: CGFloat(its.x) - 0.7, y: 14)
          }
        }
        .frame(height: 36)
      if minutes.count == laid.count, let long = minutes.max() {
        ZStack(alignment: .topLeading) {
          ForEach(Array(zip(minutes, laid).enumerated()), id: \.offset) { _, its in
            Text(its.0 == long ? "\(its.0) minutes" : "\(its.0)").font(.system(.subheadline, weight: .semibold)).foregroundStyle(Color.white).fixedSize().frame(width: 0).offset(x: CGFloat(its.1.x + its.1.wide / 2))
          }
        }
        .mindShade()
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .padding(.horizontal, Room.side)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityAddTraits(.isImage)
  }
}
/// Up gently at one end, down gently at the other, and level between.
private struct MindLow: Shape {
  func path(in rect: CGRect) -> Path {
    let end = min(84, rect.width * 0.22), out = min(42, rect.width * 0.11), high = rect.height
    func at(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: rect.minX + x, y: rect.minY + y * high) }
    let wide = rect.width
    return Path { path in
      path.move(to: at(8, 1))
      path.addCurve(to: at(3, 0.72), control1: at(1, 1), control2: at(-2, 0.86))
      path.addCurve(to: at(end, 0), control1: at(end * 0.22, 0.33), control2: at(end * 0.52, 0))
      path.addLine(to: at(wide - out, 0))
      path.addCurve(to: at(wide - 2, 0.72), control1: at(wide - out * 0.52, 0), control2: at(wide - out * 0.3, 0.36))
      path.addCurve(to: at(wide - 8, 1), control1: at(wide + 1, 0.86), control2: at(wide - 1, 1))
      path.closeSubpath()
    }
  }
}

// MARK: - Keys, a session, figures

private struct MindKeysView: View {
  let keys: [MindKey]
  @ScaledMetric(relativeTo: .body) private var day: CGFloat = 38
  @Environment(\.dynamicTypeSize) private var type

  /// (those that say which day are a trip’s, whose colours are the map’s)
  private var isWays: Bool { keys.contains { $0.day != nil } }

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Array(keys.enumerated()), id: \.offset) { nth, key in
        HStack(spacing: 12) {
          Circle().fill(MindInks.of(key.ink, isWays: isWays)).frame(width: 12, height: 12).accessibilityHidden(true)
          if let its = key.day { Text(its).font(.system(.body, weight: .semibold)).foregroundStyle(Ink.soft).frame(minWidth: day, alignment: .leading) }
          words(key)
        }
        .padding(.vertical, 11)
        .frame(minHeight: 46)
        .overlay(alignment: .bottom) { if nth + 1 < keys.count { MindHair() } }
        .accessibilityElement(children: .combine)
        .modifier(MindArrives(nth: nth, apart: 0.06))
      }
    }
    .padding(.horizontal, Room.side)
  }

  private func words(_ key: MindKey) -> some View {
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    return laid {
      Text(key.name).font(.system(.body, weight: .semibold)).foregroundStyle(Ink.main).frame(maxWidth: .infinity, alignment: .leading)
      if let end = key.end { Text(end).font(.callout).monospacedDigit().foregroundStyle(Ink.soft) }
    }
    .fixedSize(horizontal: false, vertical: true)
  }
}

/// A session side by side, each part as long and as high as it is.
private struct MindPiecesView: View {
  let pieces: [MindPiece]
  let says: String
  @State private var wide: CGFloat = 361
  private static let high: CGFloat = 105

  var body: some View {
    let laid = MindSums.pieces(pieces.map(\.wide), wide: Double(wide), gap: 4)
    ZStack(alignment: .bottomLeading) {
      ForEach(Array(zip(pieces, laid).enumerated()), id: \.offset) { nth, its in
        RoundedRectangle(cornerRadius: min(8, CGFloat(its.1.wide) / 2), style: .continuous)
          .fill(MindInks.zone(its.0.zone))
          .frame(width: CGFloat(its.1.wide), height: max(10, CGFloat(MindSums.within(its.0.high)) * Self.high))
          .modifier(MindRises(nth: nth))
          .offset(x: CGFloat(its.1.x))
      }
    }
    .frame(maxWidth: .infinity, alignment: .bottomLeading)
    .frame(height: Self.high, alignment: .bottomLeading)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .padding(.horizontal, Room.side)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityAddTraits(.isImage)
  }
}
private struct MindRises: ViewModifier {
  let nth: Int
  @State private var isUp = false
  @Environment(\.accessibilityReduceMotion) private var still

  func body(content: Content) -> some View {
    content
      .scaleEffect(y: isUp || still ? 1 : 0.001, anchor: .bottom)
      .opacity(isUp ? 1 : 0)
      .onAppear { if !isUp { withAnimation(still ? .easeOut(duration: 0.3) : .spring(response: 0.5, dampingFraction: 0.76).delay(min(0.8, Double(nth) * 0.05))) { isUp = true } } }
  }
}

private struct MindFiguresView: View {
  let figures: [MindFigure]
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let laid = type.isAccessibilitySize || figures.count > 4 ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14)) : AnyLayout(HStackLayout(alignment: .top, spacing: 14))
    laid {
      ForEach(Array(figures.enumerated()), id: \.offset) { _, one in
        VStack(alignment: .leading, spacing: 1) {
          Text(one.value).font(.system(.title, weight: .bold)).tracking(-0.6).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(Ink.main)
          Text(one.label).font(.callout).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
      }
    }
    .mindShade()
    .padding(.horizontal, Room.side)
  }
}

// MARK: - Words, a list, a table

private struct MindPassageView: View {
  let passage: MindPassage
  let writing: Bool
  var leads = false
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 17
  @ScaledMetric(relativeTo: .title3) private var large: CGFloat = 20

  var body: some View {
    let isLarge = passage.large == true
    MindWords(text: passage.text, writing: writing, font: isLarge ? .system(size: large, weight: .semibold) : .system(size: size, weight: leads ? .semibold : .regular), tracking: isLarge ? -0.2 : 0, line: isLarge ? 2 : 4)
      .foregroundStyle(passage.quiet == true ? AnyShapeStyle(Ink.soft) : AnyShapeStyle(Ink.main))
      .mindShade()
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, Room.side)
  }
}

private struct MindListView: View {
  let list: MindList
  @ScaledMetric(relativeTo: .body) private var lead: CGFloat = 24

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if let title = list.title { Text(title).font(.system(.title3, weight: .bold)).foregroundStyle(Ink.main).padding(.bottom, 6).accessibilityAddTraits(.isHeader) }
      // (a list may be long, and only what’s near the screen need be drawn)
      LazyVStack(alignment: .leading, spacing: 0) {
        ForEach(Array(list.items.enumerated()), id: \.offset) { nth, item in
          HStack(alignment: .firstTextBaseline, spacing: 10) {
            mark(nth)
            Text(item).font(.body).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
          }
          .padding(.vertical, 9)
          .frame(minHeight: 42)
          .overlay(alignment: .bottom) { if nth + 1 < list.items.count { MindHair().padding(.leading, lead + 10) } }
          .accessibilityElement(children: .combine)
        }
      }
    }
    .mindShade()
    .padding(.horizontal, Room.side)
  }

  @ViewBuilder private func mark(_ nth: Int) -> some View {
    if list.numbered == true {
      Text("\(nth + 1)").font(.system(.body, weight: .semibold)).monospacedDigit().mindGilt().frame(minWidth: lead, alignment: .leading)
    } else if list.ticks == true {
      Image(systemName: "circle").font(.body).foregroundStyle(Ink.soft).frame(minWidth: lead, alignment: .leading).accessibilityHidden(true)
    } else {
      Circle().fill().mindGilt().frame(width: 6, height: 6).frame(minWidth: lead, alignment: .leading).alignmentGuide(.firstTextBaseline) { $0[.bottom] + 3 }.accessibilityHidden(true)
    }
  }
}

/// It goes sideways under a finger where it’s wider than the page, and it’s only as wide as its words otherwise.
private struct MindTableView: View {
  let table: MindTable
  @State private var room: CGFloat = 361
  @ScaledMetric(relativeTo: .callout) private var letter: CGFloat = 8.6
  private static let gap: CGFloat = 14

  var body: some View {
    let its = MindSums.columns(table.heads, table.rows, letter: Double(letter), most: MindSums.widest(letter: Double(letter), room: Double(room)), gap: Double(Self.gap), room: Double(room))
    VStack(alignment: .leading, spacing: 8) {
      if let title = table.title { Text(title).font(.system(.title3, weight: .bold)).foregroundStyle(Ink.main).padding(.horizontal, Room.side).accessibilityAddTraits(.isHeader) }
      ScrollView(.horizontal) { laid(its.wides).padding(.horizontal, Room.side) }
        .scrollIndicators(its.fits ? .hidden : .visible)
        .scrollDisabled(its.fits)
        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
    }
    .onGeometryChange(for: CGFloat.self) { $0.size.width - Room.side * 2 } action: { room = $0 }
  }

  private func laid(_ wides: [Double]) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      if table.heads.contains(where: { !$0.isEmpty }) { row(table.heads, wides, isHead: true).overlay(alignment: .bottom) { MindHair(ink: .white.opacity(0.3)) }.accessibilityHidden(true) }
      ForEach(Array(table.rows.enumerated()), id: \.offset) { nth, cells in
        row(cells, wides, isHead: false)
          .overlay(alignment: .bottom) { if nth + 1 < table.rows.count { MindHair() } }
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(said(cells))
      }
    }
  }
  /// Each with what it’s about, for whoever hears it.
  private func said(_ cells: [String]) -> String {
    cells.enumerated().filter { !$0.element.isEmpty }.map { n, cell in n == 0 || n >= table.heads.count || table.heads[n].isEmpty ? cell : "\(table.heads[n]), \(cell)" }.joined(separator: ". ")
  }
  private func row(_ cells: [String], _ wides: [Double], isHead: Bool) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: Self.gap) {
      ForEach(Array(wides.enumerated()), id: \.offset) { n, wide in
        let ends = MindSums.isFigures(table.rows, n)
        Text(n < cells.count ? cells[n] : "")
          .font(isHead ? .subheadline : .system(.callout, weight: n == 0 ? .semibold : .regular))
          .monospacedDigit()
          .foregroundStyle(isHead ? AnyShapeStyle(Ink.soft) : AnyShapeStyle(Ink.main))
          .multilineTextAlignment(ends ? .trailing : .leading)
          .fixedSize(horizontal: false, vertical: true)
          .frame(width: CGFloat(wide), alignment: ends ? .trailing : .leading)
      }
    }
    .padding(.vertical, isHead ? 7 : 12)
  }
}

// MARK: - Where it’s from

private struct MindSourceView: View {
  let source: MindSource

  var body: some View {
    MindGoes(href: source.href) {
      VStack(alignment: .leading, spacing: 10) {
        HStack(spacing: 12) {
          if let face = source.face { FaceView(face, size: 38) } else { MindDisc(glyph: source.glyph ?? "note", fill: Color.white.opacity(0.2), ink: .white) }
          Text(source.who).font(.system(.body, weight: .semibold)).foregroundStyle(Ink.main)
          Spacer(minLength: 8)
          if let when = source.when { Text(when).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .padding(.horizontal, Room.side)
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(source.lines.enumerated()), id: \.offset) { _, line in MindLitLine(line: line) }
        }
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .modifier(MindArrives(nth: 0))
  }
}

/// The same on a page with the line: who wrote it and when, and what they wrote, on glass over the lake. The part the answer’s from is what’s large.
private struct MindNoteView: View {
  let source: MindSource

  var body: some View {
    MindGoes(href: source.href) {
      VStack(alignment: .leading, spacing: 14) {
        HStack(spacing: 12) {
          if let face = source.face { FaceView(face, size: 44) } else { MindDisc(glyph: source.glyph ?? "note", fill: Color.white.opacity(0.2), ink: .white) }
          VStack(alignment: .leading, spacing: 1) {
            Text(source.who).font(.system(.body, weight: .bold)).tracking(-0.2).foregroundStyle(Color.white)
            if let when = source.when { Text(when).font(.subheadline).foregroundStyle(Color.white.opacity(0.9)) }
          }
          Spacer(minLength: 0)
        }
        VStack(alignment: .leading, spacing: 8) {
          ForEach(Array(source.lines.enumerated()), id: \.offset) { _, line in
            Text(line.text)
              .font(line.lit == true ? .system(.title3, weight: .semibold) : .body)
              .tracking(line.lit == true ? -0.3 : 0)
              .lineSpacing(line.lit == true ? 4 : 2)
              .foregroundStyle(Color.white.opacity(line.lit == true ? 1 : 0.84))
              .fixedSize(horizontal: false, vertical: true)
          }
        }
      }
      .multilineTextAlignment(.leading)
      .padding(.horizontal, 20)
      .padding(.vertical, 18)
      .frame(maxWidth: .infinity, alignment: .leading)
      .mindBack(30)
    }
    .padding(.horizontal, Room.side - 2)
    .modifier(MindArrives(nth: 0))
  }
}

/// Something that was written. What the answer’s from is lit, and the rest is there to be read by.
private struct MindLitLine: View {
  let line: MindSource.Line
  @State private var isLit = false
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    let lit = line.lit == true
    Text(line.text)
      .font(.system(.body, weight: lit ? .semibold : .regular))
      .foregroundStyle(Color.white.opacity(lit ? 1 : contrast == .increased ? 0.85 : 0.6))
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, Room.side)
      .padding(.vertical, lit ? 12 : 6)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(alignment: .leading) { if lit { MindInks.lit.opacity(isLit ? 1 : 0) } }
      .overlay(alignment: .leading) { if lit { MindInks.sun.frame(width: 4).scaleEffect(y: isLit || still ? 1 : 0).opacity(isLit ? 1 : 0) } }
      .onAppear { if lit { withAnimation(.easeOut(duration: still ? 0.2 : 0.45).delay(still ? 0 : 0.35)) { isLit = true } } }
  }
}

// MARK: - What could be pressed

private struct MindChipsView: View {
  let acts: [Act]

  var body: some View {
    MindLines(line: 2, space: 22) { ForEach(acts) { act in MindChip(act: act) } }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, Room.side)
  }
}

struct MindChip: View {
  let act: Act
  @State private var asks = false
  @Environment(Native.self) private var native

  var body: some View {
    Button { if act.sure != nil { asks = true } else { native.press(act) } } label: {
      HStack(spacing: 8) {
        if let glyph = act.glyph { Image(systemName: MindGlyphs.symbol(glyph)).font(.system(.body, weight: .semibold)).foregroundStyle(MindInks.sun).accessibilityHidden(true) }
        Text(act.label).font(.system(.body, weight: .semibold)).foregroundStyle(Ink.main).multilineTextAlignment(.leading)
      }
      .mindShade()
      .frame(minHeight: Look.tap)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .modifier(Asking(act: act, asks: $asks))
  }
}
