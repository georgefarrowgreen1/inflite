import SwiftUI

/// Who’s to be answered. It’s read more than looked at, so it’s a strip of sky and then plain.
struct MailPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PaperPage(paper)
  }
}
