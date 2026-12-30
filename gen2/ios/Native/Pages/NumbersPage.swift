import SwiftUI

/// Their numbers: the one that matters most, very large, then the rest and their zones (Parts/DoneNumbers.swift). Where the page is read off the web’s own, it’s laid out as any other is.
struct NumbersPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { PaperPage(paper).environment(\.arrows, true) }
}
