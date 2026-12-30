import SwiftUI

/// Bikes and shoes. The bike that’s swiped to is the page: its name, how far it’s been, and what’s wearing out on it; then the shoes. One of anything
/// else, or where the page is read off the web’s own, is laid out as any other is.
struct GearPage: View {
  private let paper: Paper
  private let garage: GarageBit?
  private let before: [Part]
  private let after: [Part]

  init(_ paper: Paper) {
    self.paper = paper
    var garage: GarageBit?, before: [Part] = [], after: [Part] = []
    for part in paper.parts {
      if case .kit(.garage(let p)) = part.what, garage == nil, !p.bikes.isEmpty { garage = p } else if garage == nil { before.append(part) } else { after.append(part) }
    }
    self.garage = garage
    self.before = before
    self.after = after
  }

  var body: some View {
    if let garage {
      GarageHeld(garage) { bike, on in
        // (one that’s here by itself has a page that’s about it already)
        PageScroll(paper, title: garage.bikes.count > 1 ? bike.name : nil, says: garage.bikes.count > 1 ? bike.says : nil) {
          PartsLaid(parts: before)
          GarageStage(bikes: garage.bikes, on: on)
          GarageUnder(parts: bike.parts).id(bike.id).transition(.opacity)
          PaperParts(paper: paper, parts: after)
        }
      }
      .environment(\.arrows, true)
    } else { PaperPage(paper) }
  }
}

/// What’s about the bike that shows.
private struct GarageUnder: View {
  let parts: [Part]
  var body: some View { VStack(spacing: Room.between) { PartsLaid(parts: parts) } }
}
