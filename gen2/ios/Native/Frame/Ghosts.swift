import SwiftUI

/// The colour of something that isn’t there yet. It’s behind words, so it’s never darker than they can be read on.
struct GhostInk: ShapeStyle {
  var light = 0.11
  var dark = 0.10

  func resolve(in environment: EnvironmentValues) -> Color {
    let strong: Double = environment.colorSchemeContrast == .increased ? 1.5 : 1
    if environment.colorScheme == .dark { return Color.white.opacity(dark * strong) }
    return Color(red: 0.314, green: 0.314, blue: 0.431).opacity(light * strong)
  }
}

/// A page’s own picture in grey, while it isn’t there: it’s where its heading will be, its curve and its rows. Nothing in it moves, and nothing of it’s read out.
struct Ghosts: View {
  let kind: LateSums.Ghost
  /// Words are over it, so what would be behind them isn’t there.
  var hasWords = false
  /// The words are so large that there’s only room for those.
  var isShort = false

  /// Where the words begin, and the room they have before anything else does.
  static let words: CGFloat = 138
  private static let side: CGFloat = 24

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      GhostBar(wide: 238, tall: 56, corner: 16).padding(.leading, Self.side)
      switch kind {
      case .chart: chart
      case .map: map
      case .rows: if !isShort { ghostRows.mask { gap }.padding(.top, 14) }
      case .letter: if !isShort { lines.mask { gap }.padding(.top, 20) }
      case .form: if !isShort { boxes.mask { gap }.padding(.top, 20) }
      case .talk: if !isShort { bubbles.mask { gap }.padding(.top, 20) }
      }
    }
    .padding(.top, 17)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .accessibilityHidden(true)
  }

  /// All of it, or all but where the words are.
  private var gap: some View {
    VStack(spacing: 0) {
      Color.black.frame(height: 40)
      Color.black.opacity(hasWords ? 0 : 1).frame(height: 168)
      Color.black
    }
  }

  private var chart: some View {
    VStack(alignment: .leading, spacing: 0) {
      ZStack {
        GhostFade().clipShape(GhostCurve(isClosed: true))
        GhostCurve(isClosed: false).stroke(GhostInk(light: 0.2, dark: 0.17), style: StrokeStyle(lineWidth: 5, lineCap: .round))
      }
      .frame(height: 150)
      .padding(.top, 18)
      if !isShort {
        GhostParts().padding(.horizontal, Self.side).padding(.top, 45)
        ghostRows.padding(.top, 7)
      }
    }
  }
  private var map: some View {
    ZStack {
      RoundedRectangle(cornerRadius: 24, style: .continuous).fill(GhostInk())
      GhostWay().stroke(GhostInk(light: 0.2, dark: 0.17), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round)).padding(28).opacity(hasWords ? 0.5 : 1)
    }
    .frame(height: isShort ? 180 : 360)
    .padding(.horizontal, 16)
    .padding(.top, 18)
  }
  private var ghostRows: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array([150.0, 190, 128, 170, 142].enumerated()), id: \.offset) { at, wide in
        GhostRow(wide: CGFloat(wide)).overlay(alignment: .top) { if at > 0 { Rectangle().fill(Ink.line).frame(height: 0.7) } }
      }
    }
    .padding(.horizontal, Self.side)
  }
  private var lines: some View {
    VStack(alignment: .leading, spacing: 15) {
      ForEach(Array([1.0, 0.94, 0.98, 0.62, 0, 0.97, 1, 0.9, 0.95, 0.4].enumerated()), id: \.offset) { _, share in
        GhostLine(share: share)
      }
    }
    .padding(.horizontal, Self.side)
  }
  private var boxes: some View {
    VStack(spacing: 12) {
      ForEach(0..<5, id: \.self) { _ in RoundedRectangle(cornerRadius: 16, style: .continuous).fill(GhostInk()).frame(height: 52) }
    }
    .padding(.horizontal, 16)
  }
  private var bubbles: some View {
    VStack(spacing: 10) {
      ForEach(Array([(210.0, false), (164, false), (236, true), (190, false), (120, true), (224, true)].enumerated()), id: \.offset) { _, one in
        GhostBar(wide: CGFloat(one.0), tall: 42, corner: 20).frame(maxWidth: .infinity, alignment: one.1 ? .trailing : .leading)
      }
    }
    .padding(.horizontal, 16)
  }
}

private struct GhostBar: View {
  let wide: CGFloat
  let tall: CGFloat
  let corner: CGFloat

  var body: some View { RoundedRectangle(cornerRadius: corner, style: .continuous).fill(GhostInk()).frame(maxWidth: wide).frame(height: tall) }
}
private struct GhostRow: View {
  let wide: CGFloat

  var body: some View {
    HStack(spacing: 14) {
      Circle().fill(GhostInk()).frame(width: 32, height: 32)
      VStack(alignment: .leading, spacing: 7) {
        GhostBar(wide: wide, tall: 10, corner: 5)
        GhostBar(wide: wide * 0.6, tall: 8, corner: 4)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .frame(height: 44)
  }
}
/// One line of something to read: as wide as its share of what there is.
private struct GhostLine: View {
  let share: Double

  var body: some View {
    GeometryReader { space in
      RoundedRectangle(cornerRadius: 5, style: .continuous).fill(GhostInk()).frame(width: space.size.width * CGFloat(share))
    }
    .frame(height: 10)
  }
}
/// Three parts of one bar.
private struct GhostParts: View {
  var body: some View {
    GeometryReader { space in
      let wide: CGFloat = max(0, space.size.width - 8) / 10
      HStack(spacing: 4) {
        part(0.22).frame(width: wide * 5)
        part(0.15).frame(width: wide * 3)
        part(0.09).frame(width: wide * 2)
      }
    }
    .frame(height: 14)
  }
  private func part(_ much: Double) -> some View { RoundedRectangle(cornerRadius: 5, style: .continuous).fill(GhostInk(light: much, dark: much)) }
}
/// What’s under the curve: most of it at the top.
private struct GhostFade: View {
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let tone: Color = scheme == .dark ? Color.white.opacity(0.13) : Color(red: 0.314, green: 0.314, blue: 0.431).opacity(0.15)
    LinearGradient(colors: [tone, tone.opacity(0)], startPoint: .top, endPoint: .bottom)
  }
}
/// Going gently down, from one side of the phone to the other.
private struct GhostCurve: Shape {
  let isClosed: Bool
  private static let points: [CGPoint] = [CGPoint(x: 0, y: 4), CGPoint(x: 70, y: 8), CGPoint(x: 130, y: 17), CGPoint(x: 200, y: 22), CGPoint(x: 270, y: 30), CGPoint(x: 350, y: 45), CGPoint(x: 440, y: 54)]

  func path(in rect: CGRect) -> Path {
    let all: [CGPoint] = Self.points.map { CGPoint(x: rect.minX + $0.x / 440 * rect.width, y: rect.minY + $0.y) }
    var its = Path()
    its.move(to: all[0])
    for i in 1..<all.count {
      let mid: CGFloat = (all[i - 1].x + all[i].x) / 2
      its.addCurve(to: all[i], control1: CGPoint(x: mid, y: all[i - 1].y), control2: CGPoint(x: mid, y: all[i].y))
    }
    if isClosed {
      its.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
      its.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
      its.closeSubpath()
    }
    return its
  }
}
/// A way round, on a map.
private struct GhostWay: Shape {
  func path(in rect: CGRect) -> Path {
    func at(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: rect.minX + rect.width * x, y: rect.minY + rect.height * y) }
    var its = Path()
    its.move(to: at(0.1, 0.8))
    its.addCurve(to: at(0.36, 0.3), control1: at(0.08, 0.5), control2: at(0.22, 0.34))
    its.addCurve(to: at(0.78, 0.2), control1: at(0.52, 0.26), control2: at(0.6, 0.02))
    its.addCurve(to: at(0.9, 0.66), control1: at(0.94, 0.36), control2: at(0.98, 0.5))
    its.addCurve(to: at(0.34, 0.94), control1: at(0.78, 0.9), control2: at(0.56, 0.8))
    return its
  }
}
