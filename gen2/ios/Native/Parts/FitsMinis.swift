import SwiftUI

/// The small picture of one of the seven, from the page itself. The ghost’s grey where there’s nothing to draw, so that no place ever moves.
struct FitsMini: View {
  let id: FitsId
  let page: FitsMore?
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    RoundedRectangle(cornerRadius: 6, style: .continuous)
      .fill(page?.isGot == true ? FitsInk.of(Double(id.place) / 6, scheme) : FitsInk.ghost)
      .frame(width: 22, height: 22)
      .accessibilityHidden(true)
  }
}
