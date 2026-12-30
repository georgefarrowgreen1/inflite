import SwiftUI

/// Their routes, each with its own little shape.
struct RoutesPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PageScroll(paper) {
      ForEach(paper.parts) { part in
        if case .cards(let cards) = part.what { RouteRows(part: cards) } else { PartView(part) }
      }
      PaperParts(paper: paper, parts: [])
    }
    .environment(\.arrows, true)
  }
}

private struct RouteRows: View {
  let part: CardsPart

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = part.title { PartTitle(title: title) }
      // (there may be hundreds, and only those that are seen are drawn)
      LazyVStack(spacing: 0) {
        ForEach(Array(part.items.enumerated()), id: \.element.id) { at, card in
          VStack(spacing: 0) {
            if at > 0 { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, Room.card + RouteMark.size + 14) }
            RouteRow(card: card)
          }
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .card()
    }
  }
}

private struct RouteRow: View {
  let card: CardsPart.Card
  @EnvironmentObject private var native: Native

  var body: some View {
    Button { native.open(card.href) } label: {
      HStack(spacing: 14) {
        RouteMark(line: card.line, glyph: card.glyph)
        VStack(alignment: .leading, spacing: 2) {
          Text(card.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
          if let detail = card.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        Glyph("next", size: 15).foregroundStyle(Ink.soft).opacity(0.7)
      }
      .padding(.horizontal, Room.card)
      .padding(.vertical, 10)
      .frame(maxWidth: .infinity, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(card.href, corner: 22)
    .accessibilityElement(children: .combine)
  }
}

/// Where a route goes, as small as a stamp: north up, on the quiet green of a map.
private struct RouteMark: View {
  static let size: CGFloat = 58
  let line: String?
  let glyph: String
  @State private var points: [CGPoint] = []
  @State private var drawn: Double = 0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack {
      if points.count > 1 {
        RouteWay(points: points)
          .trim(from: 0, to: still ? 1 : drawn)
          .stroke(Glow.coral, style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
          .padding(9)
      } else {
        Image(systemName: Glyph.symbol(glyph)).font(.system(size: 20, weight: .medium)).foregroundStyle(Glow.hex(0x4c6a4a))
      }
    }
    .frame(width: Self.size, height: Self.size)
    .background(Glow.hex(0xdfeadb), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    .accessibilityHidden(true)
    .onChange(of: line, initial: true) { _, now in points = RouteWay.places(now) }
    .onAppear { withAnimation(still ? nil : .easeInOut(duration: 0.8)) { drawn = 1 } }
  }
}

private struct RouteWay: Shape {
  /// 0 to 1 each way, to scale, in the middle.
  let points: [CGPoint]

  static func places(_ line: String?) -> [CGPoint] {
    guard let line, let read = LineSums(line), let first = read.points.first else { return [] }
    let k = cos(first.lat * Double.pi / 180)
    let xs = read.points.map { LineSums.wrap($0.lon - first.lon) * k }, ys = read.points.map { -$0.lat }
    guard let west = xs.min(), let east = xs.max(), let north = ys.min(), let south = ys.max() else { return [] }
    let most = max(east - west, south - north, 1e-9)
    let aside = (most - (east - west)) / 2, down = (most - (south - north)) / 2
    return zip(xs, ys).map { x, y in CGPoint(x: (x - west + aside) / most, y: (y - north + down) / most) }
  }

  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.addLines(points.map { CGPoint(x: rect.minX + $0.x * rect.width, y: rect.minY + $0.y * rect.height) })
    return path
  }
}
