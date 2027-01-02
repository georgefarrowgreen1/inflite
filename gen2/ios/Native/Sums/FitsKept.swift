import Foundation

/// What’s slid along by itself on the pages that stand side by side, and where each is on the screen: a side swipe that begins on one is its own (`.fitsKeeps`).
/// Each answers for its own place alone. Where one picture fades into another both are there for a moment, and the first going mustn’t take the second’s place with it.
struct FitsKept {
  private var all: [UUID: CGRect] = [:]

  mutating func put(_ at: CGRect, by its: UUID) { all[its] = at }
  mutating func goes(_ its: UUID) { all[its] = nil }
  func has(_ at: CGPoint) -> Bool { all.values.contains { $0.contains(at) } }
}
