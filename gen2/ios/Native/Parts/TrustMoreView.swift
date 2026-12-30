import SwiftUI

/// A part of the pages for jobs, what Ask remembers and what it checked, drawn. `id` is the part’s, for what’s pressed.
struct TrustMoreView: View {
  let part: TrustMore
  let id: String

  var body: some View {
    switch part {
    case .trust(let p): Text(p.says)
    }
  }
}
