import SwiftUI

/// A part of the pages for their plan, the workouts and one of those, drawn. `id` is the part’s, for what’s pressed.
struct PlanMoreView: View {
  let part: PlanMore
  let id: String

  var body: some View {
    switch part {
    case .skyline(let p): Text(p.says)
    }
  }
}
