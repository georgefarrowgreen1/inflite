import SwiftUI

/// Something they did: where it went, or its own colour; its figures; and what was measured through it, slid along with a finger while a dot
/// goes along the way with it.
struct ActivityPage: View {
  private let paper: Paper
  private let map: MapPart?
  private let parts: [Part]
  @State private var spot = WaySpot()

  init(_ paper: Paper) {
    self.paper = paper
    var map: MapPart?, parts: [Part] = []
    for part in paper.parts {
      if map == nil, case .map(let p) = part.what, LineSums(p.line) != nil { map = p } else { parts.append(part) }
    }
    self.map = map
    self.parts = parts
  }

  var body: some View {
    if let map {
      HeroScroll(paper, tall: 392, map: true) { WayHero(map: map, spot: spot) } inside: { inside }.environment(\.arrows, true)
    } else if let hero = paper.hero {
      HeroScroll(paper, tall: 320) { HeroView(hero) } inside: { inside }.environment(\.arrows, true)
    } else {
      PaperPage(paper).environment(\.arrows, true)
    }
  }

  @ViewBuilder private var inside: some View {
    ForEach(parts) { part in
      if case .track(let track) = part.what, part.id == "through" { ThroughCard(part: track, id: part.id, spot: map == nil ? nil : spot) } else { PartView(part) }
    }
    PaperParts(paper: paper, parts: [])
  }
}

/// One of the things that were measured, start to finish, and which one.
private struct ThroughCard: View {
  let part: TrackPart
  let id: String
  let spot: WaySpot?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      PartTitle(title: part.title)
      VStack(alignment: .leading, spacing: 14) {
        ProfileView(part.items.map(\.part), spots: part.items.map { .init(left: $0.value, right: $0.label, under: $0.detail) }, says: part.says, spot: spot)
        if let choose = part.choose, choose.items.count > 1 {
          ChoosePartView(ChoosePart(label: part.title, title: nil, items: choose.items.map { .init(id: $0.id, label: $0.label) }, on: choose.on), id: id)
        }
      }
      .padding(Room.card)
      .environment(\.onCard, true)
      .card()
    }
  }
}
