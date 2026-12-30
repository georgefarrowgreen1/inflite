import SwiftUI

/// How it’s going: this year against the last, their best efforts, and what’s come of it (Parts/DoneGoing.swift). Where the page is read off the web’s own, it’s laid out as any other is.
struct ProgressPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { PaperPage(paper).environment(\.arrows, true) }
}
