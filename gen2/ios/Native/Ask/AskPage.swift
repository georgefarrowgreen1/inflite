import Accessibility
import SwiftUI

/// Where a question’s got to.
enum AskPhase: Equatable { case ready, thinking, answer }

/// Ask. An answer that’s drawn has a page of its own (Native/Mind); one that’s made of parts is as it was.
struct AskPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View { if let mind = paper.mind { MindPage(paper: paper, mind: mind) } else { AskOfParts(paper) } }
}

/// What they need, then a page made to answer it, its parts arriving one after the other. The page says what’s on it and why; which
/// of the three this is comes from the paper. The one orb goes through all of it, and the box to ask in is always at its foot.
private struct AskOfParts: View {
  private let paper: Paper
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ paper: Paper) { self.paper = paper }

  private var isThinking: Bool { paper.waiting == true }
  /// With something to start afresh from, it’s an answer.
  private var phase: AskPhase {
    if isThinking { return .thinking }
    let hasAnswer: Bool = paper.acts?.contains(where: { $0.id == "new" }) ?? false
    return hasAnswer ? .answer : .ready
  }
  private var box: (id: String, part: FieldPart)? {
    for part in paper.parts { if case .field(let field) = part.what { return (part.id, field) } }
    return nil
  }
  private var parts: [Part] {
    paper.parts.filter { part in
      if case .field = part.what { return false }
      return part.id != "asked"
    }
  }
  private var asked: String? {
    for part in paper.parts where part.id == "asked" { if case .say(let p) = part.what { return p.text } }
    return nil
  }
  /// Another answer’s a page of its own, so its parts arrive as the first one’s did. What only changes on a page doesn’t bring it all in again.
  private var key: String {
    switch phase {
    case .ready: return "ready"
    case .thinking: return "thinking \(paper.title)"
    case .answer: return "answer \(paper.title)"
    }
  }

  var body: some View {
    AskScroll {
      // (over an answer it’s at the side it speaks from, level with what was asked)
      ZStack(alignment: .topTrailing) {
        AskRising(phase: phase)
        if phase == .answer, let asked { AskedWords(text: asked).transition(still ? .opacity : .opacity.combined(with: .offset(y: 26))) }
      }
      ZStack(alignment: .top) {
        words
          .id(key)
          .transition(.asymmetric(insertion: .identity, removal: .opacity))
      }
    }
    .animation(still ? .easeInOut(duration: 0.2) : Animation.menu, value: key)
    .safeAreaInset(edge: .bottom, spacing: 8) { foot }
    .background { AskDusk(isBright: SceneSums.isBright(paper.scene)) }
    .environment(\.paperLook, paper.look)
    // (the lake’s dimmed here at any hour, so what’s over it is always as it is after dark)
    .environment(\.colorScheme, .dark)
    // (asked from the end of a long answer: the next begins at its top)
    .onChange(of: isThinking) { _, now in if now && shows { stage.toTop += 1 } }
    .modifier(TellsAnswer(title: paper.title, says: paper.says, phase: phase))
  }

  @ViewBuilder private var words: some View {
    switch phase {
    case .ready: AskReady(title: paper.title, says: paper.says, parts: parts, hasMore: paper.hasMore)
    case .thinking: AskThinking(title: paper.title, says: paper.says, parts: parts)
    case .answer: AskAnswer(title: paper.title, says: paper.says, parts: parts, hasMore: paper.hasMore)
    }
  }

  @ViewBuilder private var foot: some View {
    if let box {
      FieldPartView(box.part, id: box.id, isAsk: true)
        .frame(maxWidth: Room.widest)
        .padding(.horizontal, Room.side)
        .padding(.bottom, 6)
    }
  }
}

// MARK: - The three

/// What they could ask, under the orb.
private struct AskReady: View {
  let title: String
  let says: String?
  let parts: [Part]
  let hasMore: Bool

  var body: some View {
    VStack(spacing: Room.between) {
      AskTitle(title: title, says: says, isMiddle: true).padding(.top, 8).padding(.bottom, 12)
      ForEach(Array(parts.enumerated()), id: \.element.id) { nth, part in AskPart(part: part, nth: nth + 1) }
      if hasMore { NewerLine() }
    }
  }
}

/// While it looks: what they asked, what it’s doing, and a quiet way to stop where there is one.
private struct AskThinking: View {
  let title: String
  let says: String?
  let parts: [Part]
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 22) {
      AskTitle(title: title, says: says, isMiddle: true).padding(.top, 8)
      ForEach(parts) { part in
        if case .acts(let p) = part.what { AskStops(acts: p.acts).transition(.opacity) } else { PartView(part) }
      }
    }
    .frame(maxWidth: .infinity)
    .animation(still ? nil : Animation.small, value: parts)
  }
}

/// The answer: what it comes to, then what it’s made of, each part a moment after the one above it.
private struct AskAnswer: View {
  let title: String
  let says: String?
  let parts: [Part]
  let hasMore: Bool

  var body: some View {
    VStack(spacing: 12) {
      AskTitle(title: title, says: says, isMiddle: false).padding(.top, 2).padding(.bottom, 4).modifier(AskArrives(nth: 0))
      ForEach(Array(parts.enumerated()), id: \.element.id) { nth, part in AskPart(part: part, nth: nth + 1) }
      if hasMore { NewerLine().modifier(AskArrives(nth: parts.count + 1)) }
    }
  }
}

/// A part of either. What could be asked is lines over the lake, and not buttons on slabs.
private struct AskPart: View {
  let part: Part
  let nth: Int

  private var asks: [Act]? {
    guard part.id == "openers" || part.id == "then", case .acts(let p) = part.what else { return nil }
    return p.acts
  }

  var body: some View {
    if let asks {
      AskLines(acts: asks, nth: nth)
    } else {
      PartView(part).modifier(AskArrives(nth: nth))
    }
  }
}

/// Says the answer to someone who can’t see it come, and taps once for it.
private struct TellsAnswer: ViewModifier {
  let title: String
  let says: String?
  let phase: AskPhase
  @Environment(\.pageShows) private var shows

  func body(content: Content) -> some View {
    content
      .sensoryFeedback(.success, trigger: phase) { was, now in was == .thinking && now == .answer && shows }
      .onChange(of: phase) { was, now in
        guard was == .thinking, now == .answer, shows else { return }
        let words: String = [title, says].compactMap { $0 }.joined(separator: ". ")
        AccessibilityNotification.Announcement(words).post()
      }
  }
}
