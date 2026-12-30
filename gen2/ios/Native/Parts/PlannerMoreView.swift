import SwiftUI

/// A part of the pages for planning a route, drawn. `id` is the part’s, for what’s pressed.
struct PlannerMoreView: View {
  let part: PlannerMore
  let id: String

  var body: some View {
    switch part {
    case .planner(let p): Text(p.says)
    }
  }
}
