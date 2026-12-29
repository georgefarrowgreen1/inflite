import SwiftUI

/// The two names on the climb: the race at the top, and them where they’ve got to. They follow the mountain as it’s drawn.
struct PeaksPartView: View {
  let part: PeaksPart
  init(_ part: PeaksPart) { self.part = part }

  var body: some View {
    // (among other things on a page it takes no room of its own, and is over wherever the valley’s ends are on the screen)
    Color.clear
      .frame(maxWidth: .infinity)
      .frame(height: 0)
      .overlay(alignment: .topLeading) {
        GeometryReader { room in
          let here = room.frame(in: .global)
          PeaksNames(part: part, size: UIScreen.main.bounds.size)
            .offset(x: -here.minX, y: -here.minY)
        }
      }
  }
}

/// The same, over all of a page: `size` is the valley’s.
struct PeaksNames: View {
  let part: PeaksPart
  let size: CGSize
  @ObservedObject private var place = ValleyPlace.shared

  /// (so near each other that one would be over the other: then theirs goes under its place)
  private var close: Bool {
    guard let top = place.top, let you = place.you else { return false }
    return abs(top.y - you.y) * size.height < 48 && abs(top.x - you.x) * size.width < 130
  }

  var body: some View {
    ZStack(alignment: .topLeading) {
      if let top = place.top { name(part.top, at: top, under: false) }
      if let you = place.you { name(part.you, at: you, under: close) }
    }
    .frame(width: size.width, height: size.height, alignment: .topLeading)
    .allowsHitTesting(false)
    .accessibilityElement(children: .combine)
  }

  private func name(_ text: String, at: CGPoint, under: Bool) -> some View {
    Text(text)
      .font(.subheadline.weight(.semibold))
      .foregroundStyle(Ink.main)
      .lineLimit(1)
      .fixedSize()
      .padding(.horizontal, 13)
      .padding(.vertical, 7)
      .glass(18)
      // (it’s only a name on a picture, and at the largest sizes it’d cover the mountain. The page says it all in words)
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
      .alignmentGuide(.leading) { d in d.width / 2 }
      .alignmentGuide(.top) { d in under ? -9 : d.height + 9 }
      .offset(x: min(max(at.x * size.width, 62), max(62, size.width - 62)), y: at.y * size.height)
  }
}
