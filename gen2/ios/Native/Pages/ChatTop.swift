import SwiftUI

/// Who a chat’s with, in the middle at the top beside the way back: their face, their name, and where they are. Pressed, it’s all about
/// the chat. It’s in the bar with the buttons and under them, so that a press on the way back is never one on this.
struct ChatTop: View {
  let paper: Paper
  private var who: FacesPart.One? {
    for part in paper.parts { if case .faces(let its) = part.what, part.id == "who" { return its.items.first } }
    return nil
  }
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still

  /// What’s at the wider of its two sides, as it’s in the very middle: the back button, or what’s in the corner.
  private var beside: CGFloat {
    let n = CGFloat(min(2, paper.acts?.count ?? 0))
    return 16 + max(46, n * 46 + max(0, n - 1) * 10) + 8
  }
  private var spoken: String { [paper.title, paper.says].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ") }

  var body: some View {
    whole
      .accessibilityAddTraits(.isHeader)
      // (as in Apple’s own bars, it stays the size it is and shows itself large when it’s held)
      .accessibilityShowsLargeContentViewer { Text(spoken) }
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
      .padding(.horizontal, beside)
      .frame(maxWidth: .infinity)
      .frame(height: PageTop.tall)
  }

  @ViewBuilder private var whole: some View {
    if let who {
      Button { native.open(who.href) } label: { capsule }
        .buttonStyle(Pressing())
        .grows(who.href, corner: 23)
        .accessibilityLabel(spoken)
        .accessibilityHint("About this chat")
    } else {
      capsule
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken)
    }
  }

  private var capsule: some View {
    HStack(spacing: 8) {
      if let who { face(who) }
      VStack(alignment: .leading, spacing: 0) {
        Text(paper.title).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main)
        if let says = paper.says, !says.isEmpty {
          Text(says)
            .font(.caption)
            .foregroundStyle(Ink.soft)
            .minimumScaleFactor(0.85)
            .contentTransition(.opacity)
        }
      }
      .lineLimit(1)
      if who != nil { Glyph("next", size: 12).foregroundStyle(Ink.soft) }
    }
    .padding(.leading, who == nil ? 18 : 6)
    .padding(.trailing, who == nil ? 18 : 12)
    .frame(minHeight: 46)
    .glass(23, live: who != nil)
    .animation(still ? nil : Animation.small, value: paper.says)
  }

  private func face(_ one: FacesPart.One) -> some View {
    FaceView(one.face, size: 34)
      .overlay(alignment: .bottomTrailing) {
        if one.on == true {
          Circle().fill(Glow.on).frame(width: 9, height: 9).overlay { Circle().stroke(Color.white, lineWidth: 1.5) }
        }
      }
  }
}
