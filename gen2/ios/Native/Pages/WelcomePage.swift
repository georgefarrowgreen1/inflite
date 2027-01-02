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

  var body: some View { if let first { WelcomeWhole(first: first, rest: rest, hasMore: paper.hasMore) } else { PaperPage(paper) } }
}

private struct WelcomeWhole: View {
  let first: FirstBit
  let rest: [Part]
  let hasMore: Bool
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
          if hasMore { NewerLine() }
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
    .background { WelcomeDusk() }
    .environment(\.paperLook, .full)
    .environment(\.colorScheme, .dark)
    .animation(.easeInOut(duration: still ? 0.18 : 0.4), value: first.at)
    // (there’s nowhere to be pulled back to from here)
    .onChange(of: shows, initial: true) { _, now in if now { stage.isAtTop = false } }
    .onChange(of: first.at) { _, _ in AccessibilityNotification.ScreenChanged().post() }
  }
}

/// The lake a little darker where the words are, however pale the sky is there. The largest words may be anywhere on it, so it’s all of it then.
private struct WelcomeDusk: View {
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.colorSchemeContrast) private var contrast

  private var much: Double { contrast == .increased ? 0.7 : 0.52 }

  var body: some View {
    LinearGradient(
      stops: [
        .init(color: LateInk.shade.opacity(much), location: 0), .init(color: LateInk.shade.opacity(much), location: 0.56),
        .init(color: LateInk.shade.opacity(type > .xLarge ? much : 0.2), location: 0.84), .init(color: LateInk.shade.opacity(type > .xLarge ? much : 0.2), location: 1),
      ], startPoint: .top, endPoint: .bottom
    )
    // (wider than the page, so that no edge of it’s seen as the page goes aside)
    .padding(.horizontal, -400)
    .ignoresSafeArea()
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}
