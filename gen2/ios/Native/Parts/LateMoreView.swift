import SwiftUI

/// A part of the pages for the rain map, about a chat and the first time, drawn. `id` is the part’s, for what’s pressed.
struct LateMoreView: View {
  let part: LateMore
  let id: String

  var body: some View {
    switch part {
    case .late(let p): Text(p.says)
    }
  }
}
