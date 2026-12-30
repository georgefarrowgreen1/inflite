import SwiftUI

/// Finding anything: the field’s at the top beside the way back and stays there, with what was found going under it. Where the page is read off the web’s own, it’s
/// laid out as any other is.
struct FindPage: View {
  private let paper: Paper
  private let find: (part: FindBit, id: String)?

  init(_ paper: Paper) {
    self.paper = paper
    var find: (part: FindBit, id: String)?
    for part in paper.parts { if find == nil, case .kept(.find(let it)) = part.what { find = (it, part.id) } }
    self.find = find
  }

  var body: some View {
    if let find {
      KeptScroll(corner: paper.acts?.count ?? 0) {
        KeptFind(part: find.part, id: find.id, floats: true)
      } inside: {
        VStack(spacing: Room.between) { PaperParts(paper: paper, parts: paper.parts.filter { $0.id != find.id }) }
          .padding(.horizontal, Room.side)
          .padding(.top, 8)
          .padding(.bottom, 12)
          .frame(maxWidth: Room.widest)
          .frame(maxWidth: .infinity)
      }
      .environment(\.paperLook, paper.look)
    } else {
      PaperPage(paper)
    }
  }
}
