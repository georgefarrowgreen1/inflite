import SwiftUI

/// A plain page that’s one of many in a row, as a week or a month is: what’s on it is swiped to a side for the one before or after, and its two small buttons go there too.
struct TurnPage: View {
  private let paper: Paper
  @State private var pulled: CGFloat = 0
  @EnvironmentObject private var native: Native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ paper: Paper) { self.paper = paper }

  /// As far as it has to go.
  private static let far: CGFloat = 84

  private var before: String? { way("before") }
  private var after: String? { way("after") }
  private func way(_ id: String) -> String? {
    for part in paper.parts where part.id == "turn" { if case .acts(let its) = part.what { return its.acts.first { $0.id == id }?.href } }
    return nil
  }

  var body: some View {
    PageScroll(paper) {
      VStack(spacing: Room.between) { PaperParts(paper: paper, parts: paper.parts) }
        .offset(x: still ? 0 : pulled)
        .contentShape(Rectangle())
        .gesture(SidePull(right: before != nil, left: after != nil, moved: { pulled = $0 }, ended: { letGo($0) }))
    }
    .sensoryFeedback(.impact(weight: .light), trigger: abs(pulled) >= Self.far) { _, now in now }
    .onChange(of: shows) { _, _ in if pulled != 0 { pulled = 0 } }
  }

  private func letGo(_ far: CGFloat) {
    if let href = far >= Self.far ? before : far <= -Self.far ? after : nil { native.open(href) }
    withAnimation(still ? nil : Animation.page) { pulled = 0 }
  }
}
