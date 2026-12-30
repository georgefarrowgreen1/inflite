import SwiftUI

struct NotePage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { ThingPage(paper) }
}
