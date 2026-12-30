import SwiftUI

/// A part of the pages for races, bikes and shoes, and friends, drawn. `id` is the part’s, for what’s pressed.
struct KitMoreView: View {
  let part: KitMore
  let id: String

  var body: some View {
    switch part {
    case .gear(let p): Text(p.says)
    }
  }
}
