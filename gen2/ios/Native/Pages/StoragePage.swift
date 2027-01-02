import SwiftUI

/// How much room’s left, what’s in it, and where new files go. One that’s read off the web’s own is laid out as any other is.
struct StoragePage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { SettledPage(paper) }
}
