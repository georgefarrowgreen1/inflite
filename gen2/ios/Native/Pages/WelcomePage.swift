import SwiftUI

/// The first time somebody’s here: big words over the lake, one thing to answer, and one button. Where the page is read off the web’s own, it’s laid out as any other is.
struct WelcomePage: View {
  private let paper: Paper
  private let first: FirstBit?
  private let rest: [Part]

  init(_ paper: Paper) {
    self.paper = paper
    var first: FirstBit?, rest: [Part] = []
    for part in paper.parts { if case .late(.first(let p)) = part.what, first == nil { first = p } else { rest.append(part) } }
    self.first = first
    self.rest = rest
  }

  var body: some View { if let first { WelcomeWhole(first: first, rest: rest) } else { PaperPage(paper) } }
}

private struct WelcomeWhole: View {
  let first: FirstBit
  let rest: [Part]
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { room in
      ScrollView {
        VStack(alignment: .leading, spacing: Room.between) {
          LateWords(part: first).id(first.at).transition(.opacity)
          Spacer(minLength: type.isAccessibilitySize ? 20 : 60)
          PartsLaid(parts: rest)
          LateAnswers(part: first).id(first.at).transition(still ? .opacity : .opacity.combined(with: .offset(y: 14)))
          LateNext(part: first).padding(.top, 14)
        }
        .padding(.horizontal, 26)
        .padding(.top, 26)
        .padding(.bottom, 12)
        .frame(maxWidth: Room.widest, minHeight: room.size.height, alignment: .leading)
        .frame(maxWidth: .infinity)
      }
      .scrollBounceBehavior(.basedOnSize)
      .scrollIndicators(.hidden)
    }
    .environment(\.paperLook, .full)
    .environment(\.colorScheme, .dark)
    .animation(.easeInOut(duration: still ? 0.18 : 0.4), value: first.at)
    // (there’s nowhere to be pulled back to from here)
    .onChange(of: shows, initial: true) { _, now in if now { stage.isAtTop = false } }
    .onChange(of: first.at) { _, _ in AccessibilityNotification.ScreenChanged().post() }
  }
}
