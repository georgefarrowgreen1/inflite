import SwiftUI
import UIKit

/// The one scale of colour on Fitness’s seven, 0 easy to 1 hard (Sums/FitsScale.swift, which has where each thing is on it). Never for words, which are only `Ink.main` and
/// `Ink.soft`: in the light none of these can be read. Nor is one ever the only sign of something. Every other page has `Glow.zone`.
enum FitsInk {
  static func of(_ hard: Double, _ scheme: ColorScheme) -> Color { colour(FitsScale.ink(hard, dark: scheme == .dark)) }

  /// A session’s zones, 0 to 7, right in the light and the dark by themselves: what `PlanShape`’s `inks` is given.
  static func zone(_ zone: Int) -> Color { zones[min(7, max(0, zone))] }
  private static let zones: [Color] = (0...7).map { zone in both { FitsScale.ink(zone: zone, dark: $0) } }
  /// Seven that are told apart, easiest first, for a map whose key names each of them: 1 to 3 are all the one blue as zones.
  static func step(_ level: Int) -> Color { steps[min(6, max(0, level - 1))] }
  private static let steps: [Color] = (1...7).map { level in both { FitsScale.ink(FitsScale.of(step: level), dark: $0) } }

  /// Behind a picture where there’s nothing, and what’s there but nobody knows how hard it was.
  static let ghost = both { FitsScale.ghost(dark: $0) }
  static let plain = both { FitsScale.plain(dark: $0) }

  /// All of the scale between two places on it, from left to right. (In steps, as it bends on the way)
  @MainActor static func along(_ from: Double = 0, _ to: Double = 1, _ scheme: ColorScheme) -> LinearGradient {
    let steps = 16
    let stops: [Gradient.Stop] = (0...steps).map { step in
      let part = Double(step) / Double(steps)
      return Gradient.Stop(color: of(from + (to - from) * part, scheme), location: CGFloat(part))
    }
    return LinearGradient(stops: stops, startPoint: .leading, endPoint: .trailing)
  }

  /// How it felt, from the easiest: what `FrontFelt` is given.
  static func felt(_ scheme: ColorScheme) -> [Color] { FitsScale.felt.map { of($0, scheme) } }

  private static func both(_ ink: @escaping (Bool) -> FitsScale.Ink) -> Color {
    Color(uiColor: UIColor { traits in
      let its = ink(traits.userInterfaceStyle == .dark)
      return UIColor(red: CGFloat(its.red), green: CGFloat(its.green), blue: CGFloat(its.blue), alpha: CGFloat(its.clear))
    })
  }
  private static func colour(_ ink: FitsScale.Ink) -> Color { Color(red: ink.red, green: ink.green, blue: ink.blue, opacity: ink.clear) }
}
