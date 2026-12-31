import Foundation
import HealthKit
import WorkoutKit

/// The next week’s sessions on their Watch, in Apple’s own Workout app, through `WorkoutScheduler`. Off until they turn it on.
///
/// What’s sent is read already (`WatchGiven`) and taken apart (`WatchMade`): here Apple’s own are made of it, and only what’s changed is touched. They go
/// straight from this phone to the Watch, and nothing’s heard back.
@MainActor enum WatchPlans {
  /// Whether it can, which is what the page is told as `can.watch`. Until it’s true the page offers nothing.
  nonisolated static var can: Bool { WorkoutScheduler.isSupported }

  /// Whose are there.
  private static let whose = "watch.of"
  /// One thing at a time, in the order it was asked.
  private static var last: Task<Void, Never>?

  /// In place of all InFlite had put there. None is fine: it’s on, and there’s nothing this week. `account` is who’s signed in: whose they are is kept with them.
  /// Throws `.blocked` if they’ve told iOS not to, and `.off` when it can’t be done here.
  static func keep(_ plans: [WatchGiven], for account: String) async throws {
    guard can else { throw BridgeCode.off }
    var may = await WorkoutScheduler.shared.authorizationState
    if may == .notDetermined { may = await WorkoutScheduler.shared.requestAuthorization() }
    guard may == .authorized else { throw BridgeCode.blocked }
    await after {
      // (somebody may have signed out while they were answering iOS, or the last was being done)
      guard Keychain().pass?.account == account else { return }
      // (said first: if this is cut short, what did get there is still known to be theirs)
      UserDefaults.standard.set(account, forKey: whose)
      await put(plans)
      if Keychain().pass?.account != account { await clear() }
    }.value
  }

  /// They’ve turned it off: none of InFlite’s stay there.
  static func off() async { await after { await clear() }.value }

  /// Whoever’s signed in here now, or nobody, each time the app looks. Anybody else’s go, and so do theirs once the pass has ended, as Health stops then too:
  /// the page puts them back once there’s another. It’s often, so it’s nothing to do when they’re the same.
  static func match(_ account: String?) {
    guard let had = UserDefaults.standard.string(forKey: whose), had != account else { return }
    after { if Keychain().pass?.account != UserDefaults.standard.string(forKey: whose) { await clear() } }
  }

  @discardableResult private static func after(_ go: @escaping @MainActor () async -> Void) -> Task<Void, Never> {
    let before = last, next = Task { @MainActor in
      await before?.value
      await go()
    }
    last = next
    return next
  }

  private static func clear() async {
    guard UserDefaults.standard.string(forKey: whose) != nil else { return }
    await WorkoutScheduler.shared.removeAllWorkouts()
    UserDefaults.standard.removeObject(forKey: whose)
  }

  private static func put(_ plans: [WatchGiven]) async {
    let scheduler = WorkoutScheduler.shared, had = await scheduler.scheduledWorkouts
    let wants = plans.map { WatchSpot(id: $0.mark, at: $0.at(in: .current)) }
    let change = WatchChange(had: had.map { WatchSpot(id: $0.plan.id, at: WatchTime($0.date)) }, wants: wants)
    // (first, as there’s only room for so many)
    for i in change.goes { await scheduler.remove(had[i].plan, at: had[i].date) }
    let room = WorkoutScheduler.maxAllowedScheduledWorkoutCount - (had.count - change.goes.count)
    for i in change.comes.prefix(max(0, room)) {
      guard let at = wants[i].at, let made = workout(plans[i]) else { continue }
      await scheduler.schedule(WorkoutPlan(.custom(made), id: wants[i].id), at: at.parts)
    }
  }

  // MARK: Apple’s own

  private static func workout(_ given: WatchGiven) -> CustomWorkout? {
    let sport: HKWorkoutActivityType = given.sport == .ride ? .cycling : .running
    guard CustomWorkout.supportsActivity(sport) else { return nil }
    let made = WatchMade(given), blocks = made.blocks.map { block in
      IntervalBlock(steps: block.parts.map { IntervalStep($0.isWork ? .work : .recovery, step: step($0, sport)) }, iterations: block.times)
    }
    return CustomWorkout(
      activity: sport, location: .outdoor, displayName: given.title, warmup: made.warmup.map { step($0, sport) }, blocks: blocks, cooldown: made.cooldown.map { step($0, sport) })
  }

  /// (what it asks is in its name as well: a Watch only knows their watts with a power meter of its own, and may not have the alert at all)
  private static func step(_ part: WatchMade.Part, _ sport: HKWorkoutActivityType) -> WorkoutStep {
    WorkoutStep(goal: goal(part.goal, sport), alert: alert(part.target, sport), displayName: part.name)
  }

  private static func goal(_ goal: WatchMade.Goal, _ sport: HKWorkoutActivityType) -> WorkoutGoal {
    let its: WorkoutGoal
    switch goal {
    case .secs(let n): its = .time(n, .seconds)
    case .metres(let n): its = .distance(n, .meters)
    case .open: its = .open
    }
    return CustomWorkout.supportsGoal(its, activity: sport, location: .outdoor) ? its : .open
  }

  private static func alert(_ target: WatchMade.Target?, _ sport: HKWorkoutActivityType) -> (any WorkoutAlert)? {
    let its: any WorkoutAlert
    switch target {
    case nil: return nil
    case .watts(let of):
      let low = Measurement(value: of.lowerBound, unit: UnitPower.watts), high = Measurement(value: of.upperBound, unit: UnitPower.watts)
      its = PowerRangeAlert(target: low...high)
    case .speed(let of):
      let low = Measurement(value: of.lowerBound, unit: UnitSpeed.metersPerSecond), high = Measurement(value: of.upperBound, unit: UnitSpeed.metersPerSecond)
      its = SpeedRangeAlert(target: low...high, metric: .current)
    }
    return CustomWorkout.supportsAlert(its, activity: sport, location: .outdoor) ? its : nil
  }
}
