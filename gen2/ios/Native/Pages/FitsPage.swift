import SwiftUI

/// Fitness as an app at 12 has it: seven pages side by side, with a bar over them that has a small picture of each.
struct FitsPage: View {
  private let paper: Paper
  private let pages: [FitsId: FitsMore]
  @State private var hand = FitsHand()
  @Environment(Stage.self) private var stage
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ paper: Paper) {
    self.paper = paper
    pages = paper.fits
  }

  var body: some View {
    ZStack(alignment: .top) {
      ScrollView {
        VStack(alignment: .leading, spacing: 22) {
          FitsUnder(paper.fitsNotes)
          one(hand.open)
          if hand.open == .all { PaperParts(paper: paper, parts: []) }
        }
        .padding(.horizontal, Room.side)
        .padding(.vertical, 17)
        .frame(maxWidth: Room.widest)
        .frame(maxWidth: .infinity)
      }
      .scrollIndicators(.hidden)
      .id(hand.open)
      // (its top is where the bar in Library is, over the page)
      FitsBar(pages: pages, hand: hand) { go($0) }
        .frame(maxWidth: Room.widest)
        .offset(y: CGFloat(RoomsSums.barAt))
        // (read after the page, as the menu is: on iOS 27 what’s read last is what’s found on top where VoiceOver’s finger is)
        .accessibilitySortPriority(-1)
    }
    // (where it is on the screen, and not only how large: Back brings a page in a little small, and it’s measured again as it comes to rest)
    .onGeometryChange(for: CGRect.self) { CGRect(origin: $0.frame(in: .global).origin, size: $0.size) } action: { measure($0) }
    .environment(hand)
    .onChange(of: shows, initial: true) { _, now in tell(now) }
    .onDisappear { tell(false) }
    .onChange(of: stage.toTop) { _, _ in if shows { go(.all) } }
    #if DEBUG
      // (`-IFOpen ready`: begins on that page, for its picture)
      .onAppear { if let to = UserDefaults.standard.string(forKey: "IFOpen").flatMap(FitsId.init(rawValue:)) { hand.place = to.place } }
    #endif
  }

  /// The bar’s where the corner’s buttons are, which the frame leaves out while it is; and what’s pressed as `page:ready` comes here.
  private func tell(_ now: Bool) {
    if now {
      stage.barred = paper.at
      native.turns = { to in
        guard let to = FitsId(rawValue: to) else { return false }
        go(to)
        return true
      }
      native.press("page", value: hand.open.rawValue)
    } else if stage.barred == paper.at {
      stage.barred = nil
      native.turns = nil
    }
  }

  @ViewBuilder private func one(_ id: FitsId) -> some View {
    switch pages[id] {
    case .all(let p)?: FitsAllView(p, week: week, shape: shape) { go($0) }
    case .ready(let p)?: FitsReadyView(p)
    case .week(let p)?: FitsWeekView(p)
    case .shape(let p)?: FitsShapeView(p)
    case .power(let p)?: FitsPowerView(p)
    case .race(let p)?: FitsRaceView(p)
    case .ride(let p)?: FitsRideView(p)
    // (one that couldn’t be read)
    case nil: SeeAll()
    }
  }
  private var week: FitsPiece<FitsWeek>? { if case .week(let p)? = pages[.week] { p } else { nil } }
  private var shape: FitsPiece<FitsShape>? { if case .shape(let p)? = pages[.shape] { p } else { nil } }

  private func measure(_ room: CGRect) {
    let wide = Double(room.width), tall = Double(room.height), foot = Double(room.minY) + RoomsSums.barAt + Double(FitsBar.tall), menu = Double(room.maxY)
    // (only what’s changed: whatever reads one is drawn again each time it’s set)
    if hand.wide != wide { hand.wide = wide }
    if hand.tall != tall { hand.tall = tall }
    if hand.barFoot != foot { hand.barFoot = foot }
    if hand.menuTop != menu { hand.menuTop = menu }
  }

  private func go(_ to: FitsId) {
    guard to != hand.open else { return }
    hand.begins()
    withAnimation(still ? nil : Animation.page) { hand.place = to.place } completion: { hand.rests() }
    native.press("page", value: to.rawValue)
  }
}
