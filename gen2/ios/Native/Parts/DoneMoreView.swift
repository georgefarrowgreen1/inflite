import SwiftUI

/// A part of the pages for what they’ve done, how it’s going and their numbers, drawn. `id` is the part’s, for what’s pressed.
struct DoneMoreView: View {
  let part: DoneMore
  let id: String

  var body: some View {
    switch part {
    case .outings(let p): Text(p.says)
    }
  }
}
