import SwiftUI

/// A part of the pages for writing an email and adding something, drawn. `id` is the part’s, for what’s pressed.
struct LetterMoreView: View {
  let part: LetterMore
  let id: String

  var body: some View {
    switch part {
    case .letter(let p): Text(p.says)
    }
  }
}
