import Accessibility
import SwiftUI

/// Ask: what they need, then a page made to answer it, its parts arriving one after the other. The page says what’s on it and why; which
/// of the three this is comes from the paper. The box to ask in is always at its foot.
struct AskPage: View {
  private let paper: Paper
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows

  init(_ paper: Paper) { self.paper = paper }

  private var isThinking: Bool { paper.waiting == true }
  private var box: (id: String, part: FieldPart)? {
    for part in paper.parts { if case .field(let field) = part.what { return (part.id, field) } }
    return nil
  }
  private var parts: [Part] {
    paper.parts.filter { part in
      if case .field = part.what { return false }
      return true
    }
  }
  /// Another answer’s a page of its own, so its parts arrive as the first one’s did.
  private var key: String { ([paper.title, isThinking ? "…" : ""] + parts.map { $0.id }).joined(separator: "\u{1F}") }

  var body: some View {
    PageScroll(paper) {
      Group {
        if isThinking {
          AskThinking(says: paper.says, parts: parts)
        } else {
          AskParts(parts: parts, hasMore: paper.hasMore)
        }
      }
      .id(key)
    }
    .safeAreaInset(edge: .bottom, spacing: 8) { foot }
    // (asked from the end of a long answer: the next begins at its top)
    .onChange(of: isThinking) { _, now in if now && shows { stage.toTop += 1 } }
    .modifier(TellsAnswer(title: paper.title, says: paper.says, isThinking: isThinking))
  }

  @ViewBuilder private var foot: some View {
    if let box {
      FieldPartView(box.part, id: box.id)
        .environment(\.paperLook, paper.look)
        .frame(maxWidth: Room.widest)
        .padding(.horizontal, Room.side)
        .padding(.bottom, 4)
    }
  }
}

/// What the page is made of, each part a moment after the one above it.
private struct AskParts: View {
  let parts: [Part]
  let hasMore: Bool

  var body: some View {
    VStack(spacing: Room.between) {
      ForEach(Array(parts.enumerated()), id: \.element.id) { nth, part in
        PartView(part).modifier(Arrives(nth: nth))
      }
      if hasMore { SeeAll().modifier(Arrives(nth: parts.count)) }
    }
  }
}

/// While it looks: the sun, breathing slowly, and a way to stop where there is one.
private struct AskThinking: View {
  let says: String?
  let parts: [Part]
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows

  var body: some View {
    VStack(spacing: 34) {
      orb.accessibilityElement().accessibilityLabel(says ?? "Looking")
      ForEach(parts) { part in PartView(part) }
    }
    .frame(maxWidth: .infinity)
    .padding(.bottom, 40)
  }

  @ViewBuilder private var orb: some View {
    if still || !shows {
      sun
    } else {
      sun.phaseAnimator([0.9, 1.06]) { sun, size in
        sun.scaleEffect(size)
      } animation: { _ in
        .easeInOut(duration: 1.7)
      }
    }
  }

  private var sun: some View {
    SunOrb()
      .frame(width: 68, height: 68)
      .shadow(color: .black.opacity(0.28), radius: 14, y: 5)
  }
}

/// Comes up into its place, after those before it. There at once for someone who asked for less motion.
private struct Arrives: ViewModifier {
  let nth: Int
  @State private var here = false
  @Environment(\.accessibilityReduceMotion) private var still

  func body(content: Content) -> some View {
    content
      .opacity(here || still ? 1 : 0)
      .offset(y: here || still ? 0 : 26)
      .onAppear {
        guard !here else { return }
        let way: Animation? = still ? nil : Animation.spring(response: 0.55, dampingFraction: 0.82).delay(min(0.6, Double(nth) * 0.075))
        withAnimation(way) { here = true }
      }
  }
}

/// Says the answer to someone who can’t see it come, and taps once for it.
private struct TellsAnswer: ViewModifier {
  let title: String
  let says: String?
  let isThinking: Bool
  @Environment(\.pageShows) private var shows

  func body(content: Content) -> some View {
    content
      .sensoryFeedback(.success, trigger: isThinking) { was, now in was && !now && shows }
      .onChange(of: isThinking) { was, now in
        guard was, !now, shows else { return }
        let words: String = [title, says].compactMap { $0 }.joined(separator: ". ")
        AccessibilityNotification.Announcement(words).post()
      }
  }
}
