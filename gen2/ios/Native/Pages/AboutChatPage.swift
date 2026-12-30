import SwiftUI

/// About a chat: who’s in it, large, over its name; then four things to do, what’s been shared, and who can read it. Where the page is read off the web’s own, it’s laid out as any other is.
struct AboutChatPage: View {
  private let paper: Paper
  private let crowd: CrowdBit?
  private let rest: [Part]

  init(_ paper: Paper) {
    self.paper = paper
    var crowd: CrowdBit?, rest: [Part] = []
    for part in paper.parts { if case .late(.crowd(let p)) = part.what, crowd == nil, !p.faces.isEmpty { crowd = p } else { rest.append(part) } }
    self.crowd = crowd
    self.rest = rest
  }

  var body: some View {
    if let crowd {
      KeptScroll(corner: 1) { EmptyView() } inside: {
        VStack(spacing: Room.between) {
          LateCrowd(part: crowd)
          LateHead(title: paper.title, says: paper.says).padding(.bottom, 8)
          PaperParts(paper: paper, parts: rest)
        }
        .padding(.horizontal, Room.side)
        .padding(.bottom, 12)
        .frame(maxWidth: Room.widest)
      }
      .environment(\.arrows, true)
    } else { PaperPage(paper) }
  }
}

/// Its name and who’s in it, in the middle, under their faces.
private struct LateHead: View {
  let title: String
  let says: String?

  var body: some View {
    VStack(spacing: 3) {
      Text(title).font(.title.weight(.bold)).tracking(-0.5).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader)
      if let says, !says.isEmpty { Text(says).font(.body).foregroundStyle(Ink.soft) }
    }
    .multilineTextAlignment(.center)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity)
  }
}
