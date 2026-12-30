import SwiftUI

/// Someone’s own page: their colour and their face, four things to do with them, then what’s coming up, what’s shared, and how to reach them.
struct PersonPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  private var four: [Act] {
    for part in paper.parts { if part.id == "do", case .acts(let its) = part.what { return its.acts } }
    return []
  }
  private var rest: [Part] { paper.parts.filter { $0.id != "do" } }

  var body: some View {
    if let face = paper.hero?.face {
      HeroScroll(paper, tall: 330, titled: false) { PersonHero(face: face) } inside: {
        PersonHead(title: paper.title, says: paper.says)
        if !four.isEmpty { PersonActs(acts: four).padding(.bottom, 8) }
        PaperParts(paper: paper, parts: rest)
      }
    } else { PaperPage(paper) }
  }
}

/// Their own colour, lit from above, with their face in the middle of it.
private struct PersonHero: View {
  let face: Face
  @State private var isIn = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack {
      Glow.face(face.id)
      RadialGradient(colors: [Color.white.opacity(0.42), Color.clear], center: UnitPoint(x: 0.24, y: 0.06), startRadius: 0, endRadius: 300)
      LinearGradient(colors: [Color.black.opacity(0.26), Color.clear, Color.black.opacity(0.26)], startPoint: .top, endPoint: .bottom)
      FaceView(face, size: 132)
        .overlay { Circle().strokeBorder(Color.white.opacity(0.85), lineWidth: 4) }
        .shadow(color: .black.opacity(0.3), radius: 20, y: 12)
        .scaleEffect(isIn || still ? 1 : 0.72)
        .padding(.top, 44)
    }
    .onAppear { withAnimation(still ? nil : .spring(response: 0.6, dampingFraction: 0.62).delay(0.08)) { isIn = true } }
    .accessibilityHidden(true)
  }
}

/// Their name, at the top of the page, which comes up round over the colour.
private struct PersonHead: View {
  let title: String
  let says: String?

  private static let round: CGFloat = 34
  /// (the page begins this much under the colour, so its round top goes up over that as well)
  private static let up: CGFloat = round + Room.between

  var body: some View {
    PaperHead(title: title, says: says)
      .padding(.bottom, 10)
      .background(alignment: .top) {
        UnevenRoundedRectangle(topLeadingRadius: Self.round, topTrailingRadius: Self.round, style: .continuous)
          .fill(Room.ground)
          .frame(height: Self.up + 30)
          .containerRelativeFrame(.horizontal)
          .offset(y: -Self.up)
      }
  }
}

/// What’s done with them most: up to four abreast, or two in the largest letters.
private struct PersonActs: View {
  let acts: [Act]
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if type.isAccessibilitySize {
      LazyVGrid(columns: [GridItem(.flexible(), spacing: 9), GridItem(.flexible(), spacing: 9)], spacing: 9) { tiles }
    } else {
      HStack(spacing: 9) { tiles }.fixedSize(horizontal: false, vertical: true)
    }
  }
  private var tiles: some View { ForEach(acts) { PersonAct(act: $0) } }
}

private struct PersonAct: View {
  let act: Act
  @EnvironmentObject private var native: Native

  var body: some View {
    if let href = act.href { button.grows(href, corner: 22) } else { button }
  }

  private var button: some View {
    Button { native.press(act) } label: {
      VStack(spacing: 6) {
        if let glyph = act.glyph { Glyph(glyph, size: 23).foregroundStyle(Glow.words) }
        Text(act.label)
          .font(.footnote.weight(.semibold))
          .foregroundStyle(Ink.main)
          .multilineTextAlignment(.center)
          .lineLimit(2)
          .minimumScaleFactor(0.8)
      }
      .padding(.horizontal, 6)
      .padding(.top, 13)
      .padding(.bottom, 11)
      .frame(maxWidth: .infinity, minHeight: 68, maxHeight: .infinity)
      .card(22)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
  }
}
