import SwiftUI

/// A part of the pages for finding things, a file, a space and the bin, drawn. `id` is the part’s, for what’s pressed.
struct KeptMoreView: View {
  let part: KeptMore
  let id: String

  var body: some View {
    switch part {
    case .kept(let p): Text(p.says)
    }
  }
}
