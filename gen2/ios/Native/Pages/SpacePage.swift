import SwiftUI

/// A space: its name and whoever’s in it over hills that are its own, then what’s changed, what’s kept in it and what’s coming up. Where the page is read off the
/// web’s own, it’s laid out as any other is.
struct SpacePage: View {
  private let paper: Paper
  @Environment(\.dynamicTypeSize) private var type

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    if let hero = paper.hero {
      // (in the largest letters its name is on the page, where there’s room for all of it)
      let isLarge = type.isAccessibilitySize
      HeroScroll(paper, tall: isLarge ? 230 : 334, titled: isLarge) {
        SpaceHero(paper: paper, hero: hero, isSaid: !isLarge)
      } inside: {
        PaperParts(paper: paper, parts: paper.parts).padding(.top, 6)
      }
    } else {
      PaperPage(paper)
    }
  }
}

private struct SpaceHero: View {
  let paper: Paper
  let hero: Hero
  let isSaid: Bool

  private var ground: Hero {
    var it = hero
    it.faces = nil
    return it
  }

  var body: some View {
    ZStack(alignment: .bottom) {
      KeptGround(hero: ground, seed: paper.title)
      LinearGradient(colors: [Color.clear, Color.black.opacity(0.5)], startPoint: .center, endPoint: .bottom).accessibilityHidden(true)
      HStack(alignment: .bottom, spacing: 14) {
        VStack(alignment: .leading, spacing: 4) {
          if isSaid {
            Text(paper.title).font(.system(.largeTitle, weight: .bold)).tracking(-0.8).lineLimit(3).minimumScaleFactor(0.6).accessibilityAddTraits(.isHeader)
            if let says = paper.says { Text(says).font(.body).opacity(0.94).lineLimit(2) }
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        faces
      }
      .foregroundStyle(Color.white)
      .shadow(color: .black.opacity(0.35), radius: 8, y: 1)
      .multilineTextAlignment(.leading)
      .padding(.horizontal, 20)
      .padding(.bottom, 44)
      .frame(maxWidth: Room.widest)
    }
  }

  @ViewBuilder private var faces: some View {
    let all = Array((hero.faces ?? []).prefix(3))
    if !all.isEmpty {
      HStack(spacing: -14) {
        ForEach(all, id: \.id) { face in FaceView(face, size: 50).padding(2).background(Color.white, in: Circle()) }
      }
      .accessibilityHidden(true)
    }
  }
}
