import SwiftUI

/// Light or dark, the app’s icon, and what it’s all said in. One that’s read off the web’s own is laid out as any other is.
struct LookPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { SettledPage(paper) }
}
