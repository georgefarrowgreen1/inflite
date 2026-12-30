import SwiftUI

/// A part of the pages for races, bikes and shoes, and friends, drawn. `id` is the part’s, for what’s pressed.
struct KitMoreView: View {
  let part: KitMore
  let id: String

  var body: some View {
    switch part {
    case .race(let p): RaceHero(p, tall: 330, top: 20).frame(height: 330).clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    case .dates(let p): KitDates(part: p)
    case .garage(let p): GarageCard(part: p)
    case .wear(let p): KitWear(part: p)
    case .pairs(let p): KitPairs(part: p)
    case .outing(let p): KitOuting(part: p)
    case .shares(let p): KitShares(part: p)
    }
  }
}
