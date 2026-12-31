import SwiftUI

/// Ride: the last one as a ribbon with its hills under it, a finger along which goes round it, beside their best; and how it felt.
struct FitsRideView: View {
  let page: FitsPiece<FitsRide>
  init(_ page: FitsPiece<FitsRide>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      FitsSay(title: got.title, text: got.text)
      FitsUnder(page.now)
      if let figures = got.figures { FitsFigs(figures) }
      if let felt = got.felt { FitsFelt(felt) }
    }
  }
}
