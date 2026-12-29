import SwiftUI
import UIKit

extension View {
  /// Does something once, as this first comes into sight: a line draws itself then, and not while it’s still down the page.
  func firstSeen(_ does: @escaping () -> Void) -> some View { modifier(FirstSight(does: does)) }
}

private struct FirstSight: ViewModifier {
  let does: () -> Void
  @State private var did = false

  func body(content: Content) -> some View {
    let tall: CGFloat = UIScreen.main.bounds.height
    content.onGeometryChange(for: Bool.self) { room in
      let middle = room.frame(in: .global).midY
      return middle > 0 && middle < tall * 0.94
    } action: { isSeen in
      guard isSeen, !did else { return }
      did = true
      does()
    }
  }
}
