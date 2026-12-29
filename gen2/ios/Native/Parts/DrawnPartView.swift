import SwiftUI

/// Something the page draws, drawn here from the same shapes and words: a chart, a month, a route’s climb. As sharp as the screen is, and what can be pressed on it can be here.
struct DrawnPartView: View {
  private let part: DrawnPart
  @EnvironmentObject private var native: Native
  @Environment(\.onCard) private var onCard

  init(_ part: DrawnPart) { self.part = part }

  var body: some View {
    let its = drawing
      .aspectRatio(CGFloat(part.w / max(1, part.h)), contentMode: .fit)
      .frame(maxWidth: CGFloat(part.w * 1.35))
      .frame(maxWidth: .infinity)
    // (a small one sits with what’s round it, and one that’s across the page has a card to itself)
    if onCard || part.h < 40 { its } else { its.padding(12).card() }
  }

  private var drawing: some View {
    GeometryReader { room in
      let by = room.size.width / CGFloat(max(1, part.w))
      Canvas { context, _ in
        for shape in part.shapes { draw(shape, by, in: context) }
        for word in part.words { write(word, by, in: context) }
      }
      .accessibilityElement()
      .accessibilityLabel(part.says)
      .accessibilityAddTraits(.isImage)
      ForEach(part.spots ?? []) { spot in
        Button { native.go(spot.href, spot.id) } label: { Color.clear.contentShape(Rectangle()) }
          .frame(width: max(24, CGFloat(spot.w) * by), height: max(24, CGFloat(spot.h) * by))
          .position(x: CGFloat(spot.x + spot.w / 2) * by, y: CGFloat(spot.y + spot.h / 2) * by)
          .accessibilityLabel(spot.label)
      }
    }
  }

  private func draw(_ shape: DrawnPart.Shape, _ by: CGFloat, in context: GraphicsContext) {
    var path = Path()
    func at(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: CGFloat(x) * by, y: CGFloat(y) * by) }
    for move in DrawnSums.moves(shape.d) {
      switch move {
      case .move(let x, let y): path.move(to: at(x, y))
      case .line(let x, let y): path.addLine(to: at(x, y))
      case .curve(let a, let b, let c, let d, let x, let y): path.addCurve(to: at(x, y), control1: at(a, b), control2: at(c, d))
      case .close: path.closeSubpath()
      }
    }
    if let fill = shading(shape.fill, path) { context.fill(path, with: fill) }
    if let line = shading(shape.line, path) {
      context.stroke(path, with: line, style: StrokeStyle(lineWidth: CGFloat(shape.wide ?? 1) * by, lineCap: shape.round == true ? .round : .butt, lineJoin: .round, dash: (shape.dash ?? []).map { CGFloat($0) * by }))
    }
  }

  private func shading(_ words: String?, _ path: Path) -> GraphicsContext.Shading? {
    let all = DrawnSums.colours(words).map(Self.colour)
    guard let first = all.first else { return nil }
    guard all.count == 2 else { return .color(first) }
    let box = path.boundingRect
    return .linearGradient(Gradient(colors: all), startPoint: CGPoint(x: box.midX, y: box.minY), endPoint: CGPoint(x: box.midX, y: box.maxY))
  }
  private static func colour(_ c: DrawnSums.Colour) -> Color { Color(.sRGB, red: c.red, green: c.green, blue: c.blue, opacity: c.much) }

  private func write(_ word: DrawnPart.Word, _ by: CGFloat, in context: GraphicsContext) {
    guard let ink = DrawnSums.colour(word.ink) else { return }
    let text = Text(word.text).font(.system(size: max(1, CGFloat(word.size) * by), weight: word.bold == true ? .bold : .regular)).foregroundStyle(Self.colour(ink))
    context.draw(text, at: CGPoint(x: CGFloat(word.x) * by, y: CGFloat(word.y) * by), anchor: word.from == .middle ? .center : word.from == .end ? .trailing : .leading)
  }
}
