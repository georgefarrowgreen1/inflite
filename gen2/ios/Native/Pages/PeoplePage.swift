import SwiftUI

/// People, then what’s been said: who’s waiting for an answer first, whoever they’re closest to afloat, as the page has them, then everyone under their letter with a
/// way straight to each.
/// (It scrolls by itself, and not by PageScroll, as a letter has to be able to move it. What the window’s told is the same.)
struct PeoplePage: View {
  private let paper: Paper
  @State private var offset: Double = 0
  @State private var turned: Double = 0
  /// They’ve gone on past whoever’s at the top, to where a letter’s wanted.
  @State private var isDown = false
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityVoiceOverEnabled) private var listens

  init(_ paper: Paper) { self.paper = paper }

  private static let top = "people:top"
  private var letters: [PeopleLetter] {
    paper.parts.compactMap { part in
      guard case .list(let list) = part.what, list.letter == true, let title = list.title else { return nil }
      return PeopleLetter(id: part.id, title: title)
    }
  }

  /// (the letters aren’t over whoever’s afloat)
  private var hasPool: Bool {
    paper.parts.contains { if case .faces(let its) = $0.what { return its.items.contains { $0.near != nil } } else { return false } }
  }

  var body: some View {
    ScrollViewReader { reader in
      GeometryReader { room in
        scroll(room.size)
          .overlay(alignment: .trailing) {
            if letters.count > 2, isDown || listens || !hasPool {
              LetterEdge(letters: letters) { to in reader.scrollTo(to, anchor: .top) }.transition(.opacity)
            }
          }
      }
      .onChange(of: stage.toTop) { _, _ in
        if shows { withAnimation(still ? nil : Animation.page) { reader.scrollTo(Self.top, anchor: .top) } }
      }
    }
    .environment(\.paperLook, paper.look)
    .onChange(of: shows, initial: true) { _, _ in tell() }
  }

  private func scroll(_ room: CGSize) -> some View {
    ScrollView {
      // (as they’re come to: there may be hundreds)
      LazyVStack(spacing: Room.between) {
        PaperHead(title: paper.title, says: paper.says)
          .padding(.top, 10)
          .padding(.bottom, hasPool ? 4 : 22)
          .id(Self.top)
        ForEach(paper.parts) { part in PartView(part).id(part.id) }
        PaperParts(paper: paper, parts: [])
      }
      .padding(.horizontal, Room.side)
      .padding(.bottom, 12)
      .frame(minHeight: room.height, alignment: .top)
      .frame(maxWidth: Room.widest)
      .frame(maxWidth: .infinity)
    }
    .scrollIndicators(.hidden)
    .scrollDismissesKeyboard(.interactively)
    .onScrollGeometryChange(for: Double.self) { scroll in
      let end = max(0, scroll.contentSize.height + scroll.contentInsets.top + scroll.contentInsets.bottom - scroll.containerSize.height)
      return (min(end, max(0, Double(scroll.contentOffset.y + scroll.contentInsets.top))) / 12).rounded() * 12
    } action: { _, now in
      offset = now
      let down = now > 300
      if down != isDown { withAnimation(.easeOut(duration: 0.2)) { isDown = down } }
      tell()
      if shows { turned = stage.reads(to: now, since: turned) }
    }
  }

  private func tell() {
    guard shows else { return }
    stage.isAtTop = offset < 6
    let step = (min(1, max(0, offset / 130)) * 10).rounded() / 10
    if stage.veil != step { stage.veil = step }
    let up = step > 0.55
    if stage.sheetUp != up { stage.sheetUp = up }
  }
}

private struct PeopleLetter: Equatable, Identifiable {
  let id: String
  let title: String
}

/// The letters there are, down the page’s edge: pressed, or run along with a finger.
private struct LetterEdge: View {
  let letters: [PeopleLetter]
  let go: (String) -> Void
  @State private var at: Int?
  @State private var isDown = false
  @Environment(\.accessibilityReduceMotion) private var still

  private static let tall: CGFloat = 14

  var body: some View {
    GeometryReader { room in
      // (where there isn’t the room for all of them, every other one’s drawn, and all of them are still come to)
      let each = min(Self.tall, room.size.height / CGFloat(max(1, letters.count)))
      let every = max(1, Int((11 / max(1, each)).rounded(.up)))
      VStack(spacing: 0) {
        ForEach(Array(letters.enumerated()), id: \.element.id) { i, letter in
          Text(i % every == 0 ? letter.title : "")
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(Glow.words)
            .frame(width: 16, height: each)
            .fixedSize()
        }
      }
      .frame(width: 30, alignment: .trailing)
      .contentShape(Rectangle())
      .gesture(run(each))
      .overlay(alignment: .topTrailing) { if isDown, let at, letters.indices.contains(at) { bubble(letters[at].title, y: each * (CGFloat(at) + 0.5)) } }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
    }
    .frame(width: 30)
    .sensoryFeedback(.selection, trigger: at) { _, now in now != nil }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Letters")
    .accessibilityValue(at.flatMap { letters.indices.contains($0) ? letters[$0].title : nil } ?? "")
    .accessibilityHint("Goes to people by the first letter of their name")
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: move(to: (at ?? -1) + 1)
      case .decrement: move(to: (at ?? 1) - 1)
      @unknown default: break
      }
    }
  }

  private func run(_ each: CGFloat) -> some Gesture {
    DragGesture(minimumDistance: 0)
      .onChanged { finger in
        isDown = true
        move(to: Int((finger.location.y / max(1, each)).rounded(.down)))
      }
      .onEnded { _ in
        withAnimation(still ? nil : Animation.small) { isDown = false }
      }
  }

  private func move(to wanted: Int) {
    let next = min(letters.count - 1, max(0, wanted))
    guard next != at, letters.indices.contains(next) else { return }
    at = next
    go(letters[next].id)
  }

  private func bubble(_ title: String, y: CGFloat) -> some View {
    Text(title)
      .font(.title.weight(.bold))
      .foregroundStyle(Ink.main)
      .frame(width: 56, height: 56)
      .glass(28)
      .offset(x: -40, y: y - 28)
      .allowsHitTesting(false)
      .transition(.opacity)
  }
}
