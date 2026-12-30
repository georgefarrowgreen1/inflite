import SwiftUI

/// What they’ve kept. Looking for something’s first, then the last few things to leaf through, then Money and Mail, then everything.
struct LibraryPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PageScroll(paper) {
      ForEach(paper.parts) { part in
        if part.id == "search", case .acts(let p) = part.what, let act = p.acts.first { FindField(act: act) } else { PartView(part) }
      }
      if paper.hasMore { SeeAll() }
    }
  }
}

/// It looks like somewhere to write, and opens where that is.
private struct FindField: View {
  let act: Act
  @EnvironmentObject private var native: Native

  var body: some View {
    Button { native.press(act) } label: {
      HStack(spacing: 9) {
        Glyph(act.glyph ?? "search", size: 18)
        Text(act.label).font(.body)
        Spacer(minLength: 0)
      }
      .foregroundStyle(Ink.soft)
      .padding(.horizontal, 15)
      .frame(minHeight: Look.tap)
      .background(Ink.fill, in: Capsule())
      .contentShape(Capsule())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(act.href, corner: 22)
  }
}
