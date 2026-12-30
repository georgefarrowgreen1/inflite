import SwiftUI

/// A part of the pages for writing an email and adding something, drawn. `id` is the part’s, for what’s pressed. (Adding is a sheet of its own, OverSheet.swift; this is
/// what there is of it anywhere else.)
struct LetterMoreView: View {
  let part: LetterMore
  let id: String

  var body: some View {
    switch part {
    case .adding(let its):
      VStack(spacing: 16) {
        if let card = its.card { LetterAddCard(card: card) }
        LetterKinds(kinds: its.kinds, more: its.more, isRow: false)
        ActButton(its.main)
      }
    }
  }
}
