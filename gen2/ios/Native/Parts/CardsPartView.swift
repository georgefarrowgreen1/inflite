import SwiftUI

/// Things as they look, side by side to be pushed along.
struct CardsPartView: View {
  private let part: CardsPart

  init(_ part: CardsPart) { self.part = part }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      ScrollView(.horizontal) {
        HStack(alignment: .top, spacing: 12) {
          ForEach(part.items) { card in CardView(card: card) }
        }
        .padding(.horizontal, Room.side)
      }
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
      .padding(.horizontal, -Room.side)
    }
  }
}

private struct CardView: View {
  let card: CardsPart.Card
  @EnvironmentObject private var native: Native
  @Environment(\.dynamicTypeSize) private var type

  private var wide: CGFloat { type.isAccessibilitySize ? 200 : 128 }

  var body: some View {
    Button { native.open(card.href) } label: {
      VStack(alignment: .leading, spacing: 2) {
        ThumbView(card: card)
          .frame(width: wide, height: 150)
          .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
          .padding(.bottom, 6)
          .accessibilityHidden(true)
        Text(card.title)
          .font(.subheadline.weight(.semibold))
          .foregroundStyle(Ink.main)
          .lineLimit(type.isAccessibilitySize ? 3 : 1)
        if let detail = card.detail {
          Text(detail)
            .font(.footnote)
            .foregroundStyle(Ink.soft)
            .lineLimit(type.isAccessibilitySize ? 3 : 1)
        }
      }
      .multilineTextAlignment(.leading)
      .frame(width: wide, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .grows()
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
      if card.glyph == "list" { ListThumb(words: words) } else { NoteThumb(title: card.title, words: words) }
    } else {
      BigGlyph(glyph: card.glyph)
    }
  }
}

private struct NoteThumb: View {
  let title: String
  let words: [String]

  var body: some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(title).font(.system(size: 12, weight: .bold)).lineLimit(2)
      ForEach(Array(words.prefix(8).enumerated()), id: \.offset) { _, line in
        Text(line).font(.system(size: 9)).lineLimit(3)
      }
    }
    .foregroundStyle(Glow.hex(0x333333))
    .multilineTextAlignment(.leading)
    .padding(14)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(Glow.hex(0xfffdf6))
  }
}

/// What’s still to be ticked.
private struct ListThumb: View {
  let words: [String]

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(Array(words.prefix(6).enumerated()), id: \.offset) { _, line in
        HStack(spacing: 6) {
          Circle().stroke(Glow.hex(0xb9bdc9), lineWidth: 1.5).frame(width: 10, height: 10)
          Text(line).font(.system(size: 11)).lineLimit(1)
        }
      }
    }
    .foregroundStyle(Glow.hex(0x333333))
    .padding(14)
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
        .stroke(Color.white.opacity(0.9), style: StrokeStyle(lineWidth: 7, lineCap: .round, lineJoin: .round))
        .padding(20)
      RouteShape(points: points)
        .stroke(Glow.coral, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
        .padding(20)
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
      Image(systemName: Glyph.symbol(glyph)).font(.system(size: 46, weight: .medium)).foregroundStyle(.white)
    }
  }
}
