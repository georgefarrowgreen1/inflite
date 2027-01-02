import SwiftUI

/// Passkeys, where they’re signed in, and the ways back in. Showing a key, and anything that’s asked or warned of first, is the web’s own sheet. One that’s read off the web’s own is laid out as any other is.
struct SigningPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { SettledPage(paper) }
}
