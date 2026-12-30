import SwiftUI

/// A part of the pages for Astra’s garage, events, times and second screen, drawn. `id` is the part’s, for what’s pressed.
struct StudioMoreView: View {
  let part: StudioMore
  let id: String

  var body: some View {
    switch part {
    case .paints(let p): StudioPaints(part: p, id: id)
    case .event(let p):
      StudioNext(part: p)
        .padding(Room.side)
        .background(LinearGradient(colors: [StudioInk.dusk, StudioInk.night], startPoint: .top, endPoint: .bottom))
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        .environment(\.colorScheme, .dark)
    case .meets(let p): StudioMeets(part: p)
    case .board(let p): StudioBoard(part: p)
    case .chase(let p): StudioChaseCard(part: p)
    case .tv(let p): StudioTV(part: p)
    case .gears(let p): StudioGears(part: p)
    }
  }
}
