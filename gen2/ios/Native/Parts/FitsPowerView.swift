import SwiftUI

/// Power: six petals, each what they can hold for so long inside the most it could be, and the session that would help most.
struct FitsPowerView: View {
  let page: FitsPiece<FitsPower>
  init(_ page: FitsPiece<FitsPower>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      FitsFigs(got.petals.map { FitsFig(value: $0.value ?? "–", label: $0.label) })
      FitsSay(title: got.title, text: got.text)
      FitsUnder(page.now)
    }
  }
}
