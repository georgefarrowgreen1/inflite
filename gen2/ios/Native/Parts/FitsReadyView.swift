import SwiftUI

/// Ready: a score as an arc that comes apart into what it’s made of, and fourteen nights under it.
struct FitsReadyView: View {
  let page: FitsPiece<FitsReady>
  init(_ page: FitsPiece<FitsReady>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      if let score = got.score { Text(score.value).font(.largeTitle.weight(.semibold)).foregroundStyle(Ink.main).frame(maxWidth: .infinity, minHeight: 240).accessibilityLabel(score.says) }
      FitsSay(title: got.title, text: got.text)
      FitsUnder(page.now)
      FitsFigs((got.nights ?? []).map { FitsFig(value: $0.value, label: $0.label) })
    }
  }
}
