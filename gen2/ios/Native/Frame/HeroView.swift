import SwiftUI

/// What a page about one thing begins with, up behind the clock: its own colour, moving very slightly, or its picture; its glyph; a route’s
/// shape drawing itself; whose it is. `HeroScroll` lets it out as they pull and drifts it as they scroll.
struct HeroView: View {
  let hero: Hero
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var isIn = false
  /// (scrolled away, it keeps still)
  @State private var isSeen = true

  init(_ hero: Hero) { self.hero = hero }

  private var pair: (Color, Color) { Glow.of(hero.sort) }

  var body: some View {
    ZStack {
      if let pic = hero.pic, native.picture(pic) != nil {
        Color.black.overlay { Picture(pic) }.clipped()
      } else {
        Field(one: pair.0, two: pair.1, moves: shows && isSeen && !still)
        if let line = hero.line {
          let shape = HeroLine(line)
          shape.trim(from: 0, to: isIn ? 1 : 0).stroke(Color.black.opacity(0.22), style: StrokeStyle(lineWidth: 11, lineCap: .round, lineJoin: .round)).offset(y: 3).padding(.horizontal, 54).padding(.top, 110).padding(.bottom, 84)
          shape.trim(from: 0, to: isIn ? 1 : 0).stroke(Color.white, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round)).padding(.horizontal, 54).padding(.top, 110).padding(.bottom, 84)
        } else if hero.face == nil, hero.faces == nil, let glyph = hero.glyph {
          Image(systemName: Glyph.symbol(glyph))
            .symbolVariant(.fill)
            .font(.system(size: 150, weight: .bold))
            .foregroundStyle(LinearGradient(colors: [Color.white.opacity(0.42), Color.white.opacity(0.1)], startPoint: .top, endPoint: .bottom))
            .rotationEffect(.degrees(isIn || still ? -8 : 4))
            .scaleEffect(isIn || still ? 1 : 0.82)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
            .padding(.top, 76)
            .padding(.trailing, 6)
        }
      }
      LinearGradient(colors: [Color.black.opacity(0.34), Color.clear, Color.clear, Color.black.opacity(words ? 0.5 : 0.12)], startPoint: .top, endPoint: .bottom)
      foot
    }
    .onAppear { withAnimation(still ? nil : .spring(response: hero.line == nil ? 0.7 : 1.4, dampingFraction: hero.line == nil ? 0.7 : 1).delay(0.12)) { isIn = true } }
    .onScrollVisibilityChange(threshold: 0.01) { isSeen = $0 }
    .accessibilityElement(children: .combine)
    // (with no words it’d be an empty stop on the way down the page)
    .accessibilityHidden(true, isEnabled: !words)
  }

  private var words: Bool { hero.big != nil || hero.says != nil }

  private var foot: some View {
    VStack(alignment: .leading, spacing: 4) {
      Spacer(minLength: 0)
      if let face = hero.face {
        FaceView(face, size: 108)
          .overlay { Circle().strokeBorder(Color.white.opacity(0.85), lineWidth: 3) }
          .shadow(color: .black.opacity(0.28), radius: 16, y: 8)
          .scaleEffect(isIn || still ? 1 : 0.7)
          .frame(maxWidth: .infinity)
          .padding(.bottom, words ? 6 : 26)
      } else if let faces = hero.faces, !faces.isEmpty {
        HStack(spacing: -14) {
          ForEach(Array(faces.prefix(5).enumerated()), id: \.element.id) { n, face in
            FaceView(face, size: 62)
              .overlay { Circle().strokeBorder(Color.white.opacity(0.85), lineWidth: 2.5) }
              .offset(x: isIn || still ? 0 : -18 * CGFloat(n))
              .zIndex(Double(5 - n))
          }
        }
        .padding(.bottom, 4)
      }
      if let big = hero.big { Text.close(big, by: -1).font(.system(size: 46, weight: .bold)).minimumScaleFactor(0.5).lineLimit(1).contentTransition(.numericText()) }
      if let says = hero.says { Text(says).font(.body.weight(.medium)).lineLimit(2) }
    }
    .foregroundStyle(Color.white)
    .shadow(color: .black.opacity(0.35), radius: 8, y: 1)
    .frame(maxWidth: .infinity, alignment: hero.face == nil ? .leading : .center)
    .multilineTextAlignment(hero.face == nil ? .leading : .center)
    .padding(.horizontal, 22)
    .padding(.bottom, 20)
    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
  }
}

/// Two colours with some light in them, drifting: slowly enough that it’s never what’s looked at.
private struct Field: View {
  let one: Color
  let two: Color
  let moves: Bool

  var body: some View {
    TimelineView(.animation(minimumInterval: 1 / 20, paused: !moves)) { now in
      let t = moves ? now.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 3600) : 0
      let a = Float(sin(t * 0.23) * 0.14), b = Float(cos(t * 0.19) * 0.14)
      let points: [SIMD2<Float>] = [[0, 0], [0.5, 0], [1, 0], [0, 0.5 + b], [0.5 + a, 0.46 - b], [1, 0.5 - a], [0, 1], [0.5, 1], [1, 1]]
      let colors: [Color] = [one, one, two, one, two, two, two, one, two]
      ZStack {
        MeshGradient(width: 3, height: 3, points: points, colors: colors)
        RadialGradient(colors: [Color.white.opacity(0.3), Color.clear], center: UnitPoint(x: 0.2 + CGFloat(a), y: 0.12), startRadius: 0, endRadius: 260)
      }
    }
    .accessibilityHidden(true)
  }
}

/// A route’s shape, as big as it fits.
struct HeroLine: Shape {
  let spots: [CGPoint]

  init(_ encoded: String) {
    let read = RideFollow.decode(encoded)
    let mid = (read.map(\.lat).min() ?? 0) / 2 + (read.map(\.lat).max() ?? 0) / 2, k = cos(mid * .pi / 180)
    spots = read.map { CGPoint(x: $0.lon * k, y: -$0.lat) }
  }

  func path(in rect: CGRect) -> Path {
    guard spots.count > 1, let left = spots.map(\.x).min(), let right = spots.map(\.x).max(), let top = spots.map(\.y).min(), let low = spots.map(\.y).max() else { return Path() }
    let size = min(rect.width / max(right - left, 1e-9), rect.height / max(low - top, 1e-9))
    let dx = rect.midX - (left + right) / 2 * size, dy = rect.midY - (top + low) / 2 * size
    var path = Path()
    for (n, spot) in spots.enumerated() {
      let to = CGPoint(x: spot.x * size + dx, y: spot.y * size + dy)
      if n == 0 { path.move(to: to) } else { path.addLine(to: to) }
    }
    return path
  }
}

/// A page about one thing: its hero, its name, and what’s on it.
struct ThingPage: View {
  private let paper: Paper
  private let tall: CGFloat

  init(_ paper: Paper, tall: CGFloat = 320) {
    self.paper = paper
    self.tall = tall
  }

  var body: some View {
    if let hero = paper.hero {
      HeroScroll(paper, tall: tall) { HeroView(hero) } inside: {
        ForEach(paper.parts) { PartView($0) }
        if paper.hasMore { NewerLine() }
      }
    } else { PaperPage(paper) }
  }
}
