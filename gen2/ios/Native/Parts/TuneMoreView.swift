import SwiftUI

/// A part of the pages for connections, signing in, storage and the look, drawn. `id` is the part’s, for what’s pressed.
struct TuneMoreView: View {
  let part: TuneMore
  let id: String

  var body: some View {
    switch part {
    case .tune(let p): Text(p.says)
    }
  }
}
