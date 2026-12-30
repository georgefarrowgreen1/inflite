import SwiftUI

/// The last few things as they look, one in front of another, leafed through with a finger. One’s always in the middle: the rest lean away from it,
/// each by how far off it is.
struct CardsPartView: View {
  private let part: CardsPart
  /// The one in the middle.
  @State private var at: String?
  @State private var room: CGFloat = 390
  @Environment(\.dynamicTypeSize) private var type

  init(_ part: CardsPart) {
    self.part = part
    // (the second, so that there’s one to each side, and both ways to go)
    _at = State(initialValue: part.items.count > 2 ? part.items[1].id : part.items.first?.id)
  }

  private var wide: CGFloat { type.isAccessibilitySize ? 250 : 200 }

  var body: some View {
    ScrollView(.horizontal) {
      LazyHStack(alignment: .top, spacing: 14) {
        ForEach(part.items) { card in CardView(card: card, wide: wide, isIn: card.id == at) }
      }
      .scrollTargetLayout()
    }
    .scrollTargetBehavior(.viewAligned)
    .scrollPosition(id: $at, anchor: .center)
    .contentMargins(.horizontal, max(Room.side, (room - wide) / 2), for: .scrollContent)
    .scrollIndicators(.hidden)
    .scrollClipDisabled()
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { room = $0 }
    .padding(.horizontal, -Room.side)
    .padding(.vertical, 8)
    .sensoryFeedback(.selection, trigger: at)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(part.title ?? "Recent")
  }
}

private struct CardView: View {
  let card: CardsPart.Card
  let wide: CGFloat
  let isIn: Bool
  @EnvironmentObject private var native: Native
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let still = still, step = wide + 14
    Button { native.open(card.href) } label: {
      VStack(spacing: 2) {
        ThumbView(card: card)
          .frame(width: wide, height: 252)
          .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
          .overlay { RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Ink.line, lineWidth: 0.5) }
          .shadow(color: .black.opacity(0.16), radius: 14, y: 8)
          .grows(card.href, corner: 22)
          .padding(.bottom, 12)
          .accessibilityHidden(true)
        Text(card.title)
          .font(.body.weight(.semibold))
          .foregroundStyle(Ink.main)
          .lineLimit(type.isAccessibilitySize ? 3 : 1)
        if let detail = card.detail {
          Text(detail)
            .font(.subheadline)
            .foregroundStyle(Ink.soft)
            .lineLimit(type.isAccessibilitySize ? 3 : 1)
        }
      }
      .multilineTextAlignment(.center)
      .frame(width: wide)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .visualEffect { content, spot in
      let across = spot.bounds(of: .scrollView(axis: .horizontal))?.width ?? 390
      let away = (spot.frame(in: .scrollView(axis: .horizontal)).midX - across / 2) / step
      let much = min(1.5, abs(away))
      return content
        .scaleEffect(still ? 1 : 1 - 0.1 * min(1.4, much))
        .rotation3DEffect(.degrees(still ? 0 : -26 * Double(max(-1.2, min(1.2, away)))), axis: (x: 0, y: 1, z: 0), perspective: 0.4)
        .opacity(1 - 0.22 * Double(much))
    }
    .zIndex(isIn ? 1 : 0)
    .accessibilityLabel([card.title, card.detail].compactMap { $0 }.joined(separator: ", "))
  }
}

/// What it looks like: a picture, a route’s shape, the first of its words, or what kind of thing it is. It’s paper, so it’s the same by night, and
/// as its words are only there to be known by they don’t grow: the title under it does.
private struct ThumbView: View {
  let card: CardsPart.Card

  var body: some View {
    if card.pic != nil {
      Picture(card.pic)
    } else if let line = card.line, let route = LineSums(line) {
      RouteThumb(points: route.points)
    } else if let words = card.words, !words.isEmpty {
      if card.glyph == "list" { ListThumb(title: card.title, words: words) } else { NoteThumb(title: card.title, words: words) }
    } else {
      BigGlyph(glyph: card.glyph)
    }
  }
}

private struct NoteThumb: View {
  let title: String
  let words: [String]

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(title).font(.system(size: 19, weight: .bold)).lineLimit(2)
      ForEach(Array(words.prefix(8).enumerated()), id: \.offset) { _, line in
        Text(line).font(.system(size: 15)).lineSpacing(3).lineLimit(4)
      }
    }
    .foregroundStyle(Glow.hex(0x333333))
    .multilineTextAlignment(.leading)
    .padding(18)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(Glow.hex(0xfffdf6))
  }
}

/// What’s still to be ticked.
private struct ListThumb: View {
  let title: String
  let words: [String]

  var body: some View {
    VStack(alignment: .leading, spacing: 11) {
      Text(title).font(.system(size: 19, weight: .bold)).lineLimit(2)
      ForEach(Array(words.prefix(6).enumerated()), id: \.offset) { _, line in
        HStack(spacing: 9) {
          Circle().stroke(Glow.hex(0xb9bdc9), lineWidth: 2).frame(width: 17, height: 17)
          Text(line).font(.system(size: 15)).lineLimit(1)
        }
      }
    }
    .foregroundStyle(Glow.hex(0x333333))
    .padding(18)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(Color.white)
  }
}

private struct RouteThumb: View {
  let points: [LineSums.Point]

  var body: some View {
    ZStack {
      Rectangle().fill(Glow.hex(0xdfeadb))
      RouteShape(points: points)
        .stroke(Color.white.opacity(0.9), style: StrokeStyle(lineWidth: 10, lineCap: .round, lineJoin: .round))
        .padding(30)
      RouteShape(points: points)
        .stroke(Glow.coral, style: StrokeStyle(lineWidth: 5.5, lineCap: .round, lineJoin: .round))
        .padding(30)
    }
  }
}

/// The line itself, north up, as large as it goes without being stretched.
private struct RouteShape: Shape {
  let points: [LineSums.Point]

  func path(in rect: CGRect) -> Path {
    var path = Path()
    guard let first = points.first else { return path }
    // (each from the first, the short way round, so that one over the date line is still one line)
    let narrow = cos(first.lat * Double.pi / 180)
    let xs: [Double] = points.map { LineSums.wrap($0.lon - first.lon) * narrow }
    let ys: [Double] = points.map { first.lat - $0.lat }
    let left = xs.min() ?? 0, right = xs.max() ?? 0, top = ys.min() ?? 0, bottom = ys.max() ?? 0
    let much = max((right - left) / Double(max(1, rect.width)), (bottom - top) / Double(max(1, rect.height)), 0.0000001)
    for i in points.indices {
      let x = rect.midX + CGFloat((xs[i] - (left + right) / 2) / much)
      let y = rect.midY + CGFloat((ys[i] - (top + bottom) / 2) / much)
      if i == 0 { path.move(to: CGPoint(x: x, y: y)) } else { path.addLine(to: CGPoint(x: x, y: y)) }
    }
    return path
  }
}

private struct BigGlyph: View {
  let glyph: String

  var body: some View {
    let two = Glow.pair(glyph)
    ZStack {
      LinearGradient(colors: [two.0, two.1], startPoint: .top, endPoint: .bottom)
      Image(systemName: Glyph.symbol(glyph)).font(.system(size: 72, weight: .medium)).foregroundStyle(.white)
    }
  }
}
