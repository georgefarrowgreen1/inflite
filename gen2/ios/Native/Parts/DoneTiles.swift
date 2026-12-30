import SwiftUI

/// The name of a month and what came of it.
struct OutingHead: View {
  let title: String
  let says: String?
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 12))
    laid {
      Text(title).font(.title.weight(.bold)).tracking(-0.6).foregroundStyle(Ink.main).frame(maxWidth: .infinity, alignment: .leading)
      if let says { Text(says).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .padding(.horizontal, 4)
    .padding(.top, 20)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }
}

/// All of a month, where a page isn’t laying it out a line at a time.
struct OutingMonth: View {
  let part: OutingsBit

  var body: some View {
    VStack(alignment: .leading, spacing: CGFloat(TileSums.gap)) {
      if let title = part.title { OutingHead(title: title, says: part.says) }
      ForEach(Array(OutingLine.of(part, turned: false).enumerated()), id: \.offset) { _, line in OutingLineView(line: line, isNamed: false) }
    }
  }
}

/// A line of tiles, with what’s on it.
struct OutingLine: Equatable {
  var items: [OutingsBit.One]
  var isBig: Bool
  var turned: Bool

  static func of(_ part: OutingsBit, turned: Bool) -> [OutingLine] {
    TileSums.lines(count: part.items.count, big: part.items.firstIndex { $0.id == part.big }).map { line in
      OutingLine(items: line.at.map { part.items[$0] }, isBig: line.isBig, turned: turned)
    }
  }
}

struct OutingLineView: View {
  let line: OutingLine
  /// What each is called is under its figure: it’s that they’re looking for.
  let isNamed: Bool
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if type.isAccessibilitySize {
      VStack(spacing: CGFloat(TileSums.gap)) { ForEach(line.items) { OutingRow(one: $0) } }
    } else {
      TilesLaid(isBig: line.isBig, turned: line.turned) {
        ForEach(Array(line.items.enumerated()), id: \.element.id) { at, one in
          OutingTile(one: one, isBig: line.isBig && at == 0, isNamed: isNamed)
        }
      }
    }
  }
}

private struct TilesLaid: Layout {
  let isBig: Bool
  let turned: Bool

  private func boxes(_ count: Int, _ wide: CGFloat) -> [TileSums.Box] { TileSums.boxes(count, isBig: isBig, turned: turned, wide: Double(wide)) }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let wide: CGFloat = proposal.replacingUnspecifiedDimensions(by: CGSize(width: 360, height: 0)).width
    return CGSize(width: wide, height: CGFloat(TileSums.tall(boxes(subviews.count, wide))))
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (view, box) in zip(subviews, boxes(subviews.count, bounds.width)) {
      let at = CGPoint(x: bounds.minX + CGFloat(box.x), y: bounds.minY + CGFloat(box.y))
      view.place(at: at, proposal: ProposedViewSize(width: CGFloat(box.wide), height: CGFloat(box.tall)))
    }
  }
}

/// Held, it’s shown larger with all its figures, and can be opened from there.
private struct Peeked: ViewModifier {
  let one: OutingsBit.One
  @Environment(Native.self) private var native

  func body(content: Content) -> some View {
    content.contextMenu {
      Button { native.open(one.href) } label: { Label("Open", systemImage: "arrow.up.right") }
    } preview: {
      VStack(alignment: .leading, spacing: 6) {
        OutingMark(one: one, thick: 4, isDrawn: true).frame(width: 268, height: 210).padding(.bottom, 8)
        Text(one.title).font(.title3.weight(.bold)).foregroundStyle(Ink.main)
        Text(one.says).font(.subheadline).foregroundStyle(Ink.soft)
      }
      .multilineTextAlignment(.leading)
      .frame(width: 268, alignment: .leading)
      .padding(22)
      .background(Room.paper)
    }
  }
}

private struct OutingTile: View {
  let one: OutingsBit.One
  let isBig: Bool
  let isNamed: Bool
  @State private var drawn = false
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 42
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Button { native.open(one.href) } label: {
      VStack(alignment: .leading, spacing: 0) {
        OutingMark(one: one, thick: isBig ? 4.5 : 3.2, isDrawn: drawn || still)
          .padding(isBig ? 22 : 11)
          .padding(.bottom, isBig ? -12 : -7)
        words.padding(.horizontal, isBig ? 18 : 12).padding(.bottom, isBig ? 15 : 9)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
      .overlay(alignment: .topTrailing) { mark }
      .card(22)
      .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
    .buttonStyle(Pressing())
    .grows(one.href, corner: 22)
    .modifier(Peeked(one: one))
    .firstSeen { withAnimation(still ? nil : .easeInOut(duration: isBig ? 1.1 : 0.8)) { drawn = true } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(one.title)
    .accessibilityValue(one.says)
    .accessibilityAddTraits(.isButton)
  }

  @ViewBuilder private var words: some View {
    if isBig {
      VStack(alignment: .leading, spacing: 0) {
        Text(one.value).font(.system(size: large, weight: .heavy)).tracking(-1.4).monospacedDigit().foregroundStyle(Ink.main).lineLimit(1).minimumScaleFactor(0.5)
        Text([one.unit, one.title].compactMap { $0 }.joined(separator: ", ")).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(2).multilineTextAlignment(.leading)
      }
    } else {
      VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
          Text(one.value).font(.callout.weight(.bold)).tracking(-0.3).monospacedDigit().foregroundStyle(Ink.main)
          if let unit = one.unit { Text(unit).font(.caption).foregroundStyle(Ink.soft) }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        if isNamed { Text(one.title).font(.caption).foregroundStyle(Ink.soft).lineLimit(2).multilineTextAlignment(.leading) }
      }
    }
  }

  @ViewBuilder private var mark: some View {
    if let mark = one.mark { Glyph(mark, size: isBig ? 17 : 13).foregroundStyle(Glow.words).padding(isBig ? 16 : 10) }
  }
}

/// The same, for someone who reads large: one to a line, with all its words.
private struct OutingRow: View {
  let one: OutingsBit.One
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.open(one.href) } label: {
      VStack(alignment: .leading, spacing: 8) {
        OutingMark(one: one, thick: 4, isDrawn: true).frame(width: 96, height: 96)
        Text([one.value, one.unit].compactMap { $0 }.joined(separator: " ")).font(.title2.weight(.bold)).foregroundStyle(Ink.main)
        Text(one.title).font(.body.weight(.semibold)).foregroundStyle(Ink.main)
        Text(one.says).font(.subheadline).foregroundStyle(Ink.soft)
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .padding(Room.card)
      .frame(maxWidth: .infinity, alignment: .leading)
      .card(22)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(one.href, corner: 22)
    .accessibilityElement(children: .combine)
  }
}

/// The shape it made: its way, what it was made of, or its sport’s glyph.
struct OutingMark: View {
  let one: OutingsBit.One
  let thick: CGFloat
  let isDrawn: Bool
  /// Lit, as a road is at night.
  var glows = false

  private var ink: Color {
    switch one.sort {
    case "ride": return Glow.hex(0xe97c22)
    case "run": return Glow.hex(0xe4506a)
    case "swim": return Glow.hex(0x3b94b0)
    case "walk": return Glow.hex(0x2fa37a)
    default: return Glow.hex(0x7f869d)
    }
  }

  var body: some View {
    ZStack {
      if let shape = one.shape, shape.count >= 6 {
        OutingWay(flat: shape)
          .trim(from: 0, to: isDrawn ? 1 : 0)
          .stroke(ink, style: StrokeStyle(lineWidth: thick, lineCap: .round, lineJoin: .round))
          .padding(thick / 2)
          .background { if glows { OutingWay(flat: shape).trim(from: 0, to: isDrawn ? 1 : 0).stroke(ink.opacity(0.22), style: StrokeStyle(lineWidth: thick * 2.8, lineCap: .round, lineJoin: .round)).padding(thick / 2) } }
      } else if let blocks = one.blocks, !blocks.isEmpty {
        OutingBlocks(blocks: blocks, isUp: isDrawn)
      } else {
        Glyph(one.glyph, size: thick * 9).foregroundStyle(ink)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .accessibilityHidden(true)
  }
}

struct OutingWay: Shape {
  let flat: [Double]

  func path(in rect: CGRect) -> Path {
    let side: CGFloat = min(rect.width, rect.height), left: CGFloat = rect.midX - side / 2, top: CGFloat = rect.midY - side / 2
    let all = TileSums.corners(flat).map { CGPoint(x: left + CGFloat($0.x) * side, y: top + CGFloat($0.y) * side) }
    var path = Path()
    guard let first = all.first, let last = all.last else { return path }
    // (it bends at each corner on its way to halfway to the next, as a road does)
    path.move(to: first)
    for i in 1..<max(1, all.count - 1) {
      let next = all[i + 1]
      path.addQuadCurve(to: CGPoint(x: (all[i].x + next.x) / 2, y: (all[i].y + next.y) / 2), control: all[i])
    }
    path.addLine(to: last)
    return path
  }
}

private struct OutingBlocks: View {
  let blocks: [[Double]]
  let isUp: Bool

  var body: some View {
    GeometryReader { room in
      let whole: Double = max(0.01, blocks.reduce(0) { $0 + ($1.first ?? 0) }), high: CGFloat = min(room.size.height, room.size.width * 0.56)
      let gap: CGFloat = blocks.count > 14 ? 1 : 2, left: CGFloat = max(0, room.size.width - gap * CGFloat(blocks.count - 1))
      HStack(alignment: .bottom, spacing: gap) {
        ForEach(blocks.indices, id: \.self) { at in
          let b = blocks[at], wide: CGFloat = left * CGFloat((b.first ?? 0) / whole), tall: CGFloat = high * CGFloat(b.count > 1 ? b[1] : 0.2)
          RoundedRectangle(cornerRadius: min(4, wide / 3), style: .continuous)
            .fill(Glow.zone(b.count > 2 ? Int(b[2]) : 1))
            .frame(width: wide, height: tall)
        }
      }
      .frame(height: high, alignment: .bottom)
      .scaleEffect(y: isUp ? 1 : 0.02, anchor: .bottom)
      .frame(width: room.size.width, height: room.size.height)
    }
  }
}
