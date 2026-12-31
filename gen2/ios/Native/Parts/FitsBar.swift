import SwiftUI

/// The seven, always there, where the corner’s buttons are on another page. The one that’s open says its name.
struct FitsBar: View {
  let pages: [FitsId: FitsMore]
  let hand: FitsHand
  let go: (FitsId) -> Void

  static let tall: CGFloat = 54

  var body: some View {
    HStack(spacing: 0) {
      ForEach(FitsId.allCases, id: \.self) { id in one(id) }
    }
    .padding(4)
    .frame(height: Self.tall)
    .glass(27)
    .padding(.horizontal, 8)
  }

  private func one(_ id: FitsId) -> some View {
    let isOn = hand.open == id
    return Button { go(id) } label: {
      FitsMini(id: id, page: pages[id])
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { if isOn { Capsule().fill(Ink.fill) } }
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    // (one that couldn’t be read has nothing to say but its name)
    .accessibilityLabel(pages[id]?.says ?? id.rawValue.capitalized)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}
