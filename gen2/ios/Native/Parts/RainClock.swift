import Observation
import SwiftUI
import UIKit

/// The time that shows on the rain map, slid by a finger or going on by itself. How it goes is in RainSums.
@MainActor @Observable final class RainClock {
  /// In quarters of an hour from now.
  private(set) var at = 0.0
  /// The quarter that’s nearest, for words: they don’t change with each frame.
  private(set) var near = 0
  private(set) var isPlaying = false
  /// A finger’s on it.
  private(set) var isHeld = false
  var many = 0 { didSet { if at > Double(max(0, many - 1)) { put(0) } } }
  var isNow: Bool { near == 0 && !isPlaying && !isHeld }

  @ObservationIgnored private var link: CADisplayLink?
  @ObservationIgnored private var last: CFTimeInterval = 0
  @ObservationIgnored private var held = 0.0

  func slide(to at: Double) {
    stop()
    if !isHeld { isHeld = true }
    put(at)
  }
  func leave() { if isHeld { isHeld = false } }
  /// One quarter on or back, for somebody who isn’t sliding it.
  func turn(_ by: Int) {
    stop()
    put(Double(min(max(0, many - 1), max(0, near + by))))
  }

  func play() {
    guard !isPlaying, many > 1 else { return }
    if at >= Double(many - 1) { put(0) }
    held = 0
    last = 0
    isPlaying = true
    let link = CADisplayLink(target: RainTick { [weak self] now in self?.step(now) }, selector: #selector(RainTick.tick(_:)))
    link.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
    link.add(to: .main, forMode: .common)
    self.link = link
  }
  func stop() {
    link?.invalidate()
    link = nil
    if isPlaying { isPlaying = false }
  }

  private func step(_ now: CFTimeInterval) {
    defer { last = now }
    guard isPlaying, last > 0 else { return }
    let next = RainSums.step(at, held: held, dt: min(0.1, now - last), many: many)
    held = next.held
    put(next.at)
  }
  private func put(_ now: Double) {
    let it = min(Double(max(0, many - 1)), max(0, now)), close = Int(it.rounded())
    if at != it { at = it }
    if near != close { near = close }
  }
}

/// What a display link tells. (It holds on to what it tells, so that can’t be the clock itself.)
private final class RainTick: NSObject {
  private let does: @MainActor (CFTimeInterval) -> Void
  init(_ does: @escaping @MainActor (CFTimeInterval) -> Void) { self.does = does }
  @objc func tick(_ link: CADisplayLink) {
    let now = link.targetTimestamp
    MainActor.assumeIsolated { does(now) }
  }
}

enum RainInk {
  static let night = Glow.hex(0x080b14)
  /// Dry, light, steady, heavy: as the rain itself is on the map.
  static func bar(_ how: Int, snow: Bool) -> Color {
    if snow { return [Color.white.opacity(0.3), Glow.hex(0xbfe9f7), Glow.hex(0x8fd6ee), Glow.hex(0x5fbfe0)][min(3, max(0, how))] }
    return [Color.white.opacity(0.3), Glow.hex(0x75c2f5), Glow.hex(0x5b8df2), Glow.hex(0xa77bf0)][min(3, max(0, how))]
  }
  static func of(_ level: RainBit.Area.Level) -> Color {
    switch level {
    case .yellow: return Glow.hex(0xffd84d)
    case .amber: return Glow.hex(0xff9f2e)
    case .red: return Glow.hex(0xff5147)
    }
  }
}
