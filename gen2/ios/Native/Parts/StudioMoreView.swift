import SwiftUI

/// A part of the pages for Astra’s garage, events, times and second screen, drawn. `id` is the part’s, for what’s pressed.
struct StudioMoreView: View {
  let part: StudioMore
  let id: String

  var body: some View {
    switch part {
    case .studio(let p): Text(p.says)
    }
  }
}
