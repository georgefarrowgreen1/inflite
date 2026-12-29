import SwiftUI

/// Who’s to be answered: what’s unread, then the rest. It’s read more than looked at, so nothing in it moves by itself: a letter that comes
/// or goes only makes room.
struct MailPage: View {
  private let paper: Paper
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PaperPage(paper)
      .animation(still ? nil : Animation.small, value: paper.parts)
  }
}
