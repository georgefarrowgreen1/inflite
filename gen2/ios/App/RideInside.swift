// RideRecorder’s own half of a ride indoors: what the trainer’s told at each press and each second, and whether the ride’s waiting for their legs. What’s
// safe is decided here, so it knows no phone and no Bluetooth, and is tried whole with a made-up trainer.
import Foundation

/// What a ride asks of its trainer. Trainer (Native/Trainer) does it.
@MainActor protocol RideTrainer: AnyObject {
  /// The watts to hold, or nil to hold nothing.
  func hold(_ watts: Double?)
  /// They’ve pressed something, so they’re there: one that was only stopped may be held again.
  func goOn()
  /// Let go of, and left.
  func giveBack()
}

@MainActor final class RideInside {
  private(set) var brain: InsideBrain
  /// It was their legs that paused it, so their legs carry it on.
  private(set) var isWaiting = false
  private let trainer: RideTrainer
  /// Milliseconds: paused for this long, and the trainer’s left for whoever else wants it.
  static let rests = 600_000.0

  init(percent: Double = 100, isEasier: Bool, trainer: RideTrainer) {
    brain = InsideBrain(percent: percent, isEasier: isEasier)
    self.trainer = trainer
  }

  /// That much easier or harder from here on. Felt at once, and not a second later. Gives what it’s come to, where that’s new.
  func turn(_ to: InsideTurn, _ one: RideGoing, at: Double) -> Double? {
    let was = brain.percent
    brain.turn(to)
    trainer.hold(aim(one, at: at))
    return brain.percent == was ? nil : brain.percent
  }

  /// The ride’s just been paused, carried on or finished. Whatever they press themselves holds: only a pause of their legs’ ends by pedalling, and one they
  /// carried on with isn’t paused again until they’ve turned.
  func pressed(_ what: RideMark.What, byLegs: Bool) {
    guard [.pause, .resume, .end].contains(what) else { return }
    isWaiting = what == .pause && byLegs
    if what == .resume, !byLegs { brain.carriedOn() }
    if what != .resume { trainer.hold(nil) }
    if what == .end { trainer.giveBack() } else if !byLegs { trainer.goOn() }
  }

  /// What the trainer’s to have on now. Nil in a part with nothing to aim for, after the last one, and while nobody’s pedalling.
  func aim(_ one: RideGoing, at: Double) -> Double? {
    guard one.state == .on, let part = one.part(at: at) else { return nil }
    return brain.aim(part.step.watts, done: part.done)
  }

  /// Each second: what their legs are doing, and what the trainer’s to do about it. `press`: as their legs would have it, which comes back here (`pressed`).
  func second(_ one: RideGoing, at: Double, _ now: RideReading, press: (RideMark.What) -> Void) {
    brain.hear(at: at, watts: now.pwr, cadence: now.cad)
    if one.state == .on, brain.legs == .stopped { press(.pause) }
    if one.state == .paused, isWaiting, brain.legs == .turning { press(.resume) }
    guard one.state == .paused, let since = one.book.record.marks.last?.at, at - since > Self.rests else { return trainer.hold(aim(one, at: at)) }
    trainer.giveBack()
    // (“Pedal to carry on” is only true while something here says when they do)
    if isWaiting, now.pwr == nil, now.cad == nil { isWaiting = false }
  }
}
