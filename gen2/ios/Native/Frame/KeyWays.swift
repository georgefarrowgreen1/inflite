import SwiftUI
import UIKit

/// For whoever has a keyboard: Escape or Command-[ goes back or shuts what’s open, Command-1 to 4 are the menu’s places and Command-K is Search. (Command-Return
/// sends, on each box’s own button.) They’re buttons that aren’t seen, as that’s what keys are given to, and they’ve no names, so that nothing takes them for the menu’s.
struct KeyWays: View {
  /// Nil where there’s no way back.
  var back: (() -> Void)?
  /// Nil where the menu can’t be gone to: a ride’s left by its own button, and a sheet’s shut first.
  var place: ((String) -> Void)?

  var body: some View {
    ZStack {
      key("[", .command) { back?() }.disabled(back == nil)
      key(.escape, []) { leave() }
      if let place {
        ForEach(Array(PageMenu.ways.enumerated()), id: \.element) { n, href in
          key(KeyEquivalent(Character(String(n + 1))), .command) { place(href) }
        }
        key("k", .command) { place("/search") }
      }
    }
    .frame(width: 0, height: 0)
    .opacity(0)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  private func key(_ key: KeyEquivalent, _ with: EventModifiers, _ does: @escaping () -> Void) -> some View {
    Button(action: does) { Color.clear }.keyboardShortcut(key, modifiers: with)
  }

  /// While they’re typing, Escape only stops that: nothing’s left by a slip.
  private func leave() {
    if let box = Self.typing(in: Screen.window) { _ = box.resignFirstResponder() } else { back?() }
  }
  private static func typing(in view: UIView?) -> UIView? {
    guard let view else { return nil }
    if view.isFirstResponder, view is UITextField || view is UITextView { return view }
    for one in view.subviews { if let its = typing(in: one) { return its } }
    return nil
  }
}
