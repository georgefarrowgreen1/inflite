import SwiftUI

/// Week: seven bars, easy under hard, with glass on the one that’s being read, and how much of each there’s been.
struct FitsWeekView: View {
  let page: FitsPiece<FitsWeek>
  init(_ page: FitsPiece<FitsWeek>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      FitsSay(title: got.title, text: got.text)
      FitsUnder(page.now)
      FitsFigs(got.strips.map { FitsFig(value: [$0.value, $0.end].compactMap { $0 }.joined(separator: " "), label: $0.label) })
    }
  }
}
