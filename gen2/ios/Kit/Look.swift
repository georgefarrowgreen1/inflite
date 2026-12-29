// Written by tools/ios-look.mjs from packages/ui/src/tokens.css. Don’t change it by hand.
import SwiftUI
import UIKit

/// The design system’s colours, spaces and text sizes, for what the app draws itself.
enum Look {
  static let ground = made(0xf3f1ee, 0x0d1020)
  static let surface = made(0xffffff, 0x1d2240)
  static let sunk = made(0xeae8e3, 0x151930)
  static let ink = made(0x171a18, 0xeef0f7)
  static let mut = made(0x5d6460, 0xa9afc6, 0x3c423e, 0xd3d8ea)
  static let line = made(0xe6e5e1, 0x2b3050, 0x8b908c, 0x7f88b5)
  static let navy = made(0x141938, 0x141938)
  static let onNavy = made(0xffffff, 0xffffff)
  static let lime = made(0xb0e52f, 0xb0e52f)
  static let onLime = made(0x10150d, 0x10150d)
  static let link = made(0x2b55c4, 0x9db9ff)
  static let rain = made(0x2f7bd6, 0x6ba6ef)
  static let bad = made(0xb3261e, 0xffb4ab)
  static let warn = made(0x8a5a00, 0xf3c969)

  static let space1: CGFloat = 4
  static let space2: CGFloat = 8
  static let space3: CGFloat = 12
  static let space4: CGFloat = 16
  static let space5: CGFloat = 20
  static let space6: CGFloat = 28
  static let space7: CGFloat = 40
  static let corner: CGFloat = 20
  /// The orb’s six colours, in order round it: red, green and blue of each, from nothing to one.
  static let orb: [Float] = [
    0.4353, 0.7020, 0.7765,
    0.9451, 0.6039, 0.7059,
    0.9333, 0.3569, 0.3843,
    0.9529, 0.6314, 0.2314,
    0.9843, 0.8627, 0.3333,
    0.9725, 0.9373, 0.7686,
  ]
  /// The least anything that can be tapped is, each way.
  static let tap: CGFloat = 44

  /// 1 to 7, as in the design system. They follow the phone’s own text size.
  static func text(_ size: Int) -> Font {
    switch size {
    case 1: return .footnote
    case 2: return .subheadline
    case 3: return .callout
    case 4: return .body
    case 5: return .title2
    case 6: return .title
    default: return .largeTitle
    }
  }

  /// Light and dark, and what each is for someone who asks for more contrast.
  private static func made(_ light: UInt32, _ dark: UInt32, _ strongLight: UInt32? = nil, _ strongDark: UInt32? = nil) -> Color {
    Color(uiColor: UIColor { traits in
      let strong = traits.accessibilityContrast == .high
      let hex = traits.userInterfaceStyle == .dark ? (strong ? strongDark ?? dark : dark) : (strong ? strongLight ?? light : light)
      return UIColor(
        red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255, blue: CGFloat(hex & 0xff) / 255, alpha: 1)
    })
  }
}
