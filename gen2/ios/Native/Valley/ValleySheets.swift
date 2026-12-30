import Foundation
import QuartzCore

/// What the valley is drawn on, for one layer. iOS has three to lend, and asking for one waits until one’s back from the screen: up to a whole
/// second when the phone’s busy. So it’s asked for away from the thread that moves the screen, and a turn with none to hand draws nothing.
final class ValleySheets: @unchecked Sendable {
  private let layer: CAMetalLayer
  private let queue = DispatchQueue(label: "ai.inflite.valley.sheets", qos: .userInteractive)
  private let lock = NSLock()
  private var held: CAMetalDrawable?
  private var isAsking = false
  /// Goes up when what’s been asked for is no longer wanted.
  private var turn = 0

  init(_ layer: CAMetalLayer) { self.layer = layer }

  /// The one that’s ready, if it’s the size the layer is now. If there’s none, one’s asked for.
  func take() -> CAMetalDrawable? {
    lock.lock()
    let one = held
    held = nil
    lock.unlock()
    if let one, CGFloat(one.texture.width) == layer.drawableSize.width, CGFloat(one.texture.height) == layer.drawableSize.height { return one }
    ask()
    return nil
  }

  /// One straight away, however long that is: for the first of a new place, which has all three.
  func now() -> CAMetalDrawable? {
    drop()
    return layer.nextDrawable()
  }

  func ask() {
    lock.lock()
    guard !isAsking, held == nil else { return lock.unlock() }
    isAsking = true
    let mine = turn
    lock.unlock()
    queue.async { [self] in
      autoreleasepool {
        let one = layer.nextDrawable()
        lock.lock()
        if mine == turn { held = one }
        isAsking = false
        lock.unlock()
      }
    }
  }

  /// Gives back what it holds: nothing more is to be drawn for now.
  func drop() {
    lock.lock()
    held = nil
    turn += 1
    lock.unlock()
  }
}
