import SwiftUI

/// What’s most likely meant, large: its own colour with hills in it, its picture, its way or whoever it is.
struct KeptBest: View {
  let part: BestBit
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    Button { native.open(part.href) } label: {
      words
        .frame(maxWidth: .infinity, minHeight: type.isAccessibilitySize ? 300 : 236, alignment: .bottomLeading)
        .background { ground }
        .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
    }
    .buttonStyle(Pressing(small: 0.98))
    .grows(part.href, corner: 30)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.name)
    .accessibilityValue(part.says)
    .accessibilityAddTraits(.isButton)
    .accessibilityAction { native.open(part.href) }
  }

  private var ground: some View {
    KeptGround(hero: part.hero, seed: part.name)
      .overlay { LinearGradient(colors: [Color.clear, Color.black.opacity(0.55)], startPoint: .center, endPoint: .bottom) }
  }

  private var words: some View {
    HStack(alignment: .bottom, spacing: 12) {
      if let face = part.hero.face { FaceView(face, size: 62).overlay { Circle().strokeBorder(Color.white, lineWidth: 2.5) } }
      VStack(alignment: .leading, spacing: 3) {
        Text(part.name).font(.largeTitle.weight(.bold)).tracking(-0.7).lineLimit(3).minimumScaleFactor(0.7)
        Text(part.says).font(.body).opacity(0.92).lineLimit(type.isAccessibilitySize ? 5 : 2)
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      Glyph("next", size: 20).padding(.bottom, 4)
    }
    .foregroundStyle(Color.white)
    .shadow(color: .black.opacity(0.35), radius: 8, y: 1)
    .padding(20)
  }
}

/// Behind something’s name: its picture where it has one, and otherwise its own colour, with a range of hills that’s always the same for it.
struct KeptGround: View {
  let hero: Hero
  let seed: String
  @Environment(Native.self) private var native

  var body: some View {
    let two = Glow.of(hero.sort)
    if let pic = hero.pic, native.picture(pic) != nil {
      Color.clear.overlay { Picture(pic) }.clipped()
    } else {
      ZStack {
        LinearGradient(colors: [two.0, Glow.hex(0xf6d3b0)], startPoint: .top, endPoint: .bottom)
        KeptHills(seed: seed + "far", rough: 0.6, high: 0.5, low: 0.42).fill(two.0.opacity(0.75))
        KeptHills(seed: seed, rough: 0.56, high: 0.68, low: 0.3).fill(LinearGradient(colors: [two.1.opacity(0.85), two.1], startPoint: .top, endPoint: .bottom))
        KeptHills(seed: seed + "near", rough: 0.5, high: 0.3, low: 0.08).fill(Color.black.opacity(0.22))
        if let line = hero.line {
          HeroLine(line).stroke(Color.white, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round)).padding(.horizontal, 70).padding(.top, 34).padding(.bottom, 104)
        }
      }
      .accessibilityHidden(true)
    }
  }
}

/// `high` and `low`: how far up its frame the hills go, and how far they come down, each 0 to 1.
struct KeptHills: Shape {
  let seed: String
  let rough: Double
  let high: Double
  let low: Double

  func path(in rect: CGRect) -> Path {
    let spots = KeptSums.hills(seed, count: 65, rough: rough)
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: rect.maxY))
    for (n, spot) in spots.enumerated() {
      let along = CGFloat(n) / CGFloat(max(1, spots.count - 1)), up = CGFloat(low + (high - low) * spot)
      path.addLine(to: CGPoint(x: rect.minX + along * rect.width, y: rect.maxY - up * rect.height))
    }
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
    path.closeSubpath()
    return path
  }
}
