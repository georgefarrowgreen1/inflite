import SwiftUI

/// What a price has done, as wide as the phone: the line and its shade, a ring where they bought and a filled one where they sold, and the one that goes with a finger.
struct InvestLine: View {
  let parts: [Double]
  let marks: [StockBit.Mark]
  let close: StockBit.Close?
  let ink: Color
  let at: Int
  /// It’s somewhere other than now.
  let isOut: Bool
  let isHeld: Bool
  @Binding var wide: CGFloat
  let moved: (CGFloat?) -> Void
  @State private var drawn = false
  @Environment(\.accessibilityReduceMotion) private var still

  static let tall: CGFloat = 206
  private var sums: TrackSums { TrackSums(parts: parts, width: Double(wide), height: Double(Self.tall)) }
  private var shows: Bool { drawn || still }

  var body: some View {
    let sums = sums, x = CGFloat(sums.x(at)), y = CGFloat(sums.y(at))
    return ZStack(alignment: .topLeading) {
      InvestCurve(parts: parts, ink: ink, shows: shows)
      if let close { InvestClose(close: close, y: CGFloat(TrackSums(parts: [close.part], width: 1, height: Double(Self.tall)).y(0))).opacity(shows ? 1 : 0) }
      ForEach(Array(marks.enumerated()), id: \.offset) { _, mark in
        InvestMarkRing(isSale: mark.sale == true, ink: ink)
          .scaleEffect(shows ? 1 : 0.2)
          .opacity(shows ? 1 : 0)
          .offset(x: CGFloat(sums.x(mark.at)) - 7.5, y: CGFloat(sums.y(mark.at)) - 7.5)
      }
      Rectangle().fill(Ink.main).opacity(isOut ? 0.28 : 0).frame(width: 1, height: Self.tall).offset(x: x - 0.5)
      Circle()
        .fill(Color.white)
        .overlay { Circle().strokeBorder(ink, lineWidth: 4) }
        .frame(width: 20, height: 20)
        .scaleEffect(isHeld ? 1.2 : shows ? 1 : 0.2)
        .opacity(shows ? 1 : 0)
        .offset(x: x - 10, y: y - 10)
    }
    .animation(still ? nil : Animation.small, value: isHeld)
    .frame(height: Self.tall)
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
    .modifier(Slid(moved: moved))
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .padding(.horizontal, -Room.side)
    .firstSeen { withAnimation(still ? nil : .easeOut(duration: 0.45)) { drawn = true } }
    .accessibilityHidden(true)
  }
}

/// (by itself, so that a finger going along it doesn’t have it drawn again)
private struct InvestCurve: View {
  let parts: [Double]
  let ink: Color
  let shows: Bool

  var body: some View {
    ZStack {
      InvestShape(parts: parts, isShade: true)
        .fill(LinearGradient(colors: [ink.opacity(0.34), ink.opacity(0)], startPoint: .top, endPoint: .bottom))
        .opacity(shows ? 1 : 0)
      InvestShape(parts: parts, isShade: false)
        .trim(from: 0, to: shows ? 1 : 0)
        .stroke(ink, style: StrokeStyle(lineWidth: 3.6, lineCap: .round, lineJoin: .round))
    }
  }
}

/// The line, a little rounded at each point, or what’s under it.
private struct InvestShape: Shape {
  let parts: [Double]
  let isShade: Bool

  func path(in rect: CGRect) -> Path {
    let sums = TrackSums(parts: parts, width: Double(rect.width), height: Double(rect.height))
    let all: [CGPoint] = parts.indices.map { CGPoint(x: rect.minX + CGFloat(sums.x($0)), y: rect.minY + CGFloat(sums.y($0))) }
    var path = Path()
    guard let first = all.first, let end = all.last, all.count > 1 else { return path }
    let bend: CGFloat = 0.12
    path.move(to: first)
    for n in 1..<all.count {
      let a = all[n - 1], b = all[n], before = all[max(0, n - 2)], after = all[min(all.count - 1, n + 1)]
      let c1 = CGPoint(x: a.x + (b.x - before.x) * bend, y: a.y + (b.y - before.y) * bend)
      let c2 = CGPoint(x: b.x - (after.x - a.x) * bend, y: b.y - (after.y - a.y) * bend)
      path.addCurve(to: b, control1: c1, control2: c2)
    }
    if isShade {
      path.addLine(to: CGPoint(x: end.x, y: rect.maxY))
      path.addLine(to: CGPoint(x: first.x, y: rect.maxY))
      path.closeSubpath()
    }
    return path
  }
}

private struct InvestMarkRing: View {
  let isSale: Bool
  let ink: Color

  var body: some View {
    Circle()
      .fill(isSale ? AnyShapeStyle(ink) : AnyShapeStyle(Room.ground))
      .overlay { Circle().strokeBorder(isSale ? AnyShapeStyle(Room.ground) : AnyShapeStyle(ink), lineWidth: 3) }
      .frame(width: 15, height: 15)
  }
}

/// Where the last close was, all the way along.
private struct InvestClose: View {
  let close: StockBit.Close
  let y: CGFloat

  var body: some View {
    InvestLevel()
      .stroke(Ink.soft, style: StrokeStyle(lineWidth: 1, dash: [3, 4]))
      .opacity(0.7)
      .frame(height: 1)
      .overlay(alignment: .bottomLeading) {
        Text(close.text).font(.caption).foregroundStyle(Ink.soft).lineLimit(1).fixedSize().padding(.leading, Room.side + 4).padding(.bottom, 3)
      }
      .offset(y: y)
  }
}

private struct InvestLevel: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: rect.midY))
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
    return path
  }
}
