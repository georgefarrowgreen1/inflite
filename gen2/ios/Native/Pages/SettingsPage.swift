import SwiftUI

/// Settings, on the plain ground. Nothing here ever moves or comes and goes by itself: what’s changed is just changed.
struct SettingsPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PaperPage(paper)
      .transaction(value: paper) { $0.animation = nil }
  }
}
