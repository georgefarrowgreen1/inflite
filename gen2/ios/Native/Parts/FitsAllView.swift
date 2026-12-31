import SwiftUI

/// All: today’s answer and what’s next, and two of the other pages as pictures that open them, straight on the ground.
struct FitsAllView: View {
  let page: FitsPiece<FitsAll>
  /// The pages its two pictures are drawn from. Nil: one couldn’t be read.
  let week: FitsPiece<FitsWeek>?
  let shape: FitsPiece<FitsShape>?
  let go: (FitsId) -> Void

  init(_ page: FitsPiece<FitsAll>, week: FitsPiece<FitsWeek>?, shape: FitsPiece<FitsShape>?, go: @escaping (FitsId) -> Void) {
    self.page = page
    self.week = week
    self.shape = shape
    self.go = go
  }

  var body: some View {
    FitsLaid(page) { got in
      FitsSay(title: got.title, text: got.text, isLarge: true)
      if let next = got.next {
        PlanShape(pieces: next.bits, gap: 3, round: 8, inks: { FitsInk.zone($0) }).frame(height: 92).padding(.horizontal, FitsRoom.side)
        if let acts = next.acts { ActsRow(acts: acts) }
      }
      FitsUnder(page.now)
      if let head = got.week, let week { FitsHead(title: head.title, end: head.end, says: week.says) { go(.week) } }
      if let head = got.shape, let shape { FitsHead(title: head.title, end: head.end, says: shape.says) { go(.shape) } }
    }
  }
}
