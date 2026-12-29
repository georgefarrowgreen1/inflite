import SwiftUI

/// One route, on the ground itself: the map’s the whole page, and its words are over it.
struct RoutePage: View {
  private let paper: Paper
  private let map: MapPart?

  init(_ paper: Paper) {
    self.paper = paper
    map = GroundPage.map(of: paper)
  }

  var body: some View {
    if let map { GroundPage(paper: paper, map: map) } else { PaperPage(paper) }
  }
}

/// A page with a route’s map behind all of it, in place of the valley.
struct GroundPage: View {
  let paper: Paper
  let map: MapPart
  @State private var flight = Flight()
  @State private var room = CGSize.zero
  @State private var tall: CGFloat = 0
  @Environment(\.scenePhase) private var phase
  @Environment(\.pageShows) private var shows

  /// Only for one that’s over the whole page, and whose line can be read: any other is a page like the rest.
  static func map(of paper: Paper) -> MapPart? {
    guard paper.look == .full else { return nil }
    for part in paper.parts { if case .map(let map) = part.what, LineSums(map.line) != nil { return map } }
    return nil
  }

  private var others: [Part] {
    paper.parts.filter { part in
      if case .map(let one) = part.what, one == map { return false }
      return part.what != .other
    }
  }
  /// Something else already stands out: one does, at most.
  private var hasGo: Bool {
    others.contains { part in
      switch part.what {
      case .acts(let p): return p.acts.contains { $0.kind == .go }
      case .list(let p): return p.end?.kind == .go || p.rows.contains { ($0.acts ?? []).contains { $0.kind == .go } }
      default: return false
      }
    }
  }

  var body: some View {
    // (the map goes on under whatever’s in its safe area, and keeps what it’s showing clear of it)
    RouteMap(flight: flight, says: map.says)
      .safeAreaInset(edge: .top, spacing: 0) { head }
      .safeAreaInset(edge: .bottom, spacing: 0) { foot }
      .environment(\.paperLook, .full)
      .onGeometryChange(for: CGSize.self) { $0.size } action: { size in
        room = size
        take()
      }
      .onChange(of: map.line) { _, _ in take() }
      .onChange(of: phase) { _, now in if now != .active { flight.rest() } }
      .onChange(of: shows) { _, now in if !now { flight.rest() } }
      .onDisappear { flight.rest() }
  }

  private func take() {
    guard room.height > 0 else { return }
    flight.take(map.line, wide: Double(room.width / room.height), share: 0.46)
  }

  private var head: some View {
    PaperHead(title: paper.title, says: paper.says)
      .padding(.horizontal, Room.side)
      .padding(.top, 14)
      .padding(.bottom, 34)
      .frame(maxWidth: .infinity)
      .background { shade.ignoresSafeArea(edges: .top) }
      .allowsHitTesting(false)
  }

  /// Dark enough behind the words for them to be read over a pale map.
  private var shade: some View {
    let night = Color(red: 0.043, green: 0.063, blue: 0.149)
    return LinearGradient(
      stops: [.init(color: night.opacity(0.78), location: 0), .init(color: night.opacity(0.6), location: 0.7), .init(color: night.opacity(0), location: 1)],
      startPoint: .top, endPoint: .bottom)
  }

  private var foot: some View {
    VStack(spacing: Room.between) {
      ScrollView {
        VStack(spacing: Room.between) {
          if let heights = map.heights, heights.count > 1 {
            FlightHeights(heights, flight: flight).padding(.horizontal, Room.card).padding(.vertical, 12).card()
          }
          ForEach(others) { part in PartView(part) }
          if paper.hasMore { SeeAll() }
          if paper.waiting == true { ProgressView().frame(maxWidth: .infinity, minHeight: 44).accessibilityLabel("Opening") }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize)
      // (as much as there is, up to not quite half: the map’s what the page is for)
      .frame(height: min(tall, max(120, room.height * 0.42)))
      if map.fly == true { FlightButtons(flight: flight, stands: !hasGo) }
    }
    .padding(.horizontal, Room.side)
    .padding(.bottom, 4)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
  }
}
