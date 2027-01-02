import SwiftUI

/// Library as an app at 13 has it: seven pages side by side, with a bar over them that has a small picture of each; six for a guest, and where mail isn’t turned on. (How they’re turned is Frame/SidePages.swift)
struct ShelfPage: View {
  private let paper: Paper
  private let ids: [ShelfId]
  private let pages: ShelfPages

  init(_ paper: Paper) {
    self.paper = paper
    ids = paper.shelfIds
    pages = ShelfPages(paper.shelf)
  }

  /// (one that couldn’t be read keeps its place)
  private var seats: [SideSeat] { ids.map { SideSeat(id: $0.rawValue, label: pages[$0]?.label ?? $0.label, says: pages[$0]?.says, gap: $0 == .money ? 5 : 7) } }
  /// Search is the same wherever they are, and + begins with what’s of that page.
  private static let search = Act(id: "search", label: "Find", glyph: "search", href: "/search")

  var body: some View {
    let at = paper.at, pages = pages
    SidePages(
      paper, seats: seats, notes: paper.shelfNotes,
      // (one that couldn’t be read has what All has)
      tools: { id in (ShelfId(rawValue: id).flatMap { pages[$0] } ?? pages[.all]).map { StageTools(at: at, search: Self.search, add: $0.add) } },
      // (its last row’s 24 clear of the menu, as a page’s own room ends 12 over that; and nothing ends behind Search and +)
      foot: 12, slack: 60,
      // (what’s opened from here is somewhere of its own, and they come back to where they were. Going to another place in the menu is leaving)
      leaves: { Trail.isPlace($0) }
    ) { _ in
      EmptyView()
    } mini: { id in
      ShelfMini(id: ShelfId(rawValue: id) ?? .all, pages: pages).equatable()
    } inside: { id, way in
      inside(ShelfId(rawValue: id), way)
    }
  }

  @ViewBuilder private func inside(_ id: ShelfId?, _ way: FitsWay) -> some View {
    switch id.flatMap({ pages[$0] }) {
    case .all(let p)?: ShelfAllView(p, pages: pages) { way.turn(to: $0.rawValue) }
    case .mail(let p)?: ShelfMailView(p)
    case .money(let p)?: ShelfMoneyView(p) { way.tops += 1 }
    case .files(let p)?: ShelfFilesView(p)
    case .notes(let p)?: ShelfNotesView(p)
    case .lists(let p)?: ShelfListsView(p)
    case .trips(let p)?: ShelfTripsView(p, pages: pages)
    // (one that couldn’t be read)
    case nil: PieceLost()
    }
  }
}
