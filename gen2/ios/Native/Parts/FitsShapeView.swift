import SwiftUI

/// Shape: how fit they are against how tired, over eight weeks, six months or a year, with glass that’s slid to any day of it.
struct FitsShapeView: View {
  let page: FitsPiece<FitsShape>
  init(_ page: FitsPiece<FitsShape>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      FitsSay(title: got.title, text: got.line)
      FitsUnder(page.now)
      if let span = got.spans.first { FitsFigs(span.figures) }
    }
  }
}
