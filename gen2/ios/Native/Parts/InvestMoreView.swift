import SwiftUI

/// A part of the pages for an investment and a company, drawn. `id` is the part’s, for what’s pressed.
struct InvestMoreView: View {
  let part: InvestMore
  let id: String

  var body: some View {
    switch part {
    case .invest(let p): Text(p.says)
    }
  }
}
