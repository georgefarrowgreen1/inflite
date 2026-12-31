import SwiftUI

/// Race: how long there is, every week until it as tall as it’s long, and the time they’d do.
struct FitsRaceView: View {
  let page: FitsPiece<FitsRace>
  init(_ page: FitsPiece<FitsRace>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      if let days = got.days { FitsFigs([days]) }
      FitsSay(title: got.title, text: got.text)
      FitsUnder(page.now)
      FitsFigs((got.times ?? []).map { FitsFig(value: $0.value, label: $0.label) })
    }
  }
}
