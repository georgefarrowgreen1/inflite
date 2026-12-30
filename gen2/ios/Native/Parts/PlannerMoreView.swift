import SwiftUI

/// A part of the pages for planning a route, drawn. `id` is the part’s, for what’s pressed.
struct PlannerMoreView: View {
  let part: PlannerMore
  let id: String

  var body: some View {
    switch part {
    // (the page has the map and all that’s round it. By itself, it’s what’s at its foot)
    case .planner(let plan): PlannerBasics(plan: plan) {}.padding(Room.card).card()
    }
  }
}
