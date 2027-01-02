import SwiftUI

/// What’s connected, what could be, and what can get in. One that’s read off the web’s own is laid out as any other is.
struct ConnectionsPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { SettledPage(paper) }
}
