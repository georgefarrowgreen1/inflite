// Apple Health: asking, reading, and sending what's new. It only ever reads, and nothing is read or sent until someone
// turns it on in Connections. After that iOS wakes the app when there's something new, about once an hour at most.
import Foundation
import HealthKit
import UIKit

enum HealthFault: Error {
  /// there's no Health on this device
  case notHere
  /// nothing to send with: no pass, or it isn't turned on
  case noPass
  case failed
}

@MainActor final class HealthHands {
  static let shared = HealthHands()

  private static let connection = "apple-health"
  private static let kept = "health.sent"

  private let store = HKHealthStore()
  private let vault: Vault = Keychain()
  private let api = Api()
  private var watching: [HKObserverQuery] = []
  private var sending: Task<Int, Error>?
  /// Something new came while the last lot was being sent.
  private var again = false
  private var time = UIBackgroundTaskIdentifier.invalid

  private init() {}

  var isHere: Bool { HKHealthStore.isHealthDataAvailable() }
  var isOn: Bool { isHere && current != nil }

  /// The connection's key, while the account it's for is the one signed in here.
  private var current: HealthKey? {
    guard let key = vault.healthKey, key.account == vault.pass?.account else { return nil }
    return key
  }

  // MARK: What it reads

  /// What's worth waking for.
  private nonisolated static var watched: [HKSampleType] {
    [HKCategoryType(.sleepAnalysis), HKQuantityType(.restingHeartRate), HKQuantityType(.heartRateVariabilitySDNN), HKObjectType.workoutType()]
  }

  /// A workout's average heart rate and distance are asked for by themselves.
  private nonisolated static var reads: Set<HKObjectType> {
    var all = Set(watched.map { $0 as HKObjectType })
    for id in [HKQuantityTypeIdentifier.heartRate, .distanceCycling, .distanceSwimming, .distanceWalkingRunning] { all.insert(HKQuantityType(id)) }
    return all
  }

  // MARK: What the app calls

  /// At every launch, before it's finished: iOS wakes the app for what's being watched here.
  func begin() {
    if isOn { watch() }
  }

  /// iOS's own question. It never says what was answered, only that it was asked.
  func ask() async throws {
    guard isHere else { throw HealthFault.notHere }
    do { try await store.requestAuthorization(toShare: Set<HKSampleType>(), read: Self.reads) } catch { throw HealthFault.failed }
  }

  func turnOn(key: String) async throws {
    guard isHere else { throw HealthFault.notHere }
    guard let pass = vault.pass else { throw HealthFault.noPass }
    stop()
    // (a new key may be for a new connection, which has had nothing yet)
    keep(nil)
    guard vault.keep(HealthKey(account: pass.account, key: key)) else { throw HealthFault.failed }
    watch()
    Task { _ = try? await self.send() }
  }

  func turnOff() {
    stop()
    for query in watching { store.stop(query) }
    watching = []
    if isHere { store.disableAllBackgroundDelivery { _, _ in } }
    vault.remove(.health)
    keep(nil)
  }

  /// Sends what's new now. Answers with how many days that was.
  func sendNow() async throws -> Int {
    guard isHere else { throw HealthFault.notHere }
    guard isOn else { throw HealthFault.noPass }
    do { return try await send() } catch let fault as HealthFault { throw fault } catch { throw HealthFault.failed }
  }

  // MARK: Waking

  private func watch() {
    guard watching.isEmpty else { return }
    for type in Self.watched {
      let query = Self.observer(of: type)
      watching.append(query)
      store.execute(query)
      store.enableBackgroundDelivery(for: type, frequency: .hourly) { _, _ in }
    }
  }

  /// `done` is always called, whatever happened: iOS stops waking an app that doesn't.
  private nonisolated static func observer(of type: HKSampleType) -> HKObserverQuery {
    HKObserverQuery(sampleType: type, predicate: nil) { _, done, error in
      guard error == nil else { done(); return }
      Task {
        await HealthHands.shared.woken()
        done()
      }
    }
  }

  private func woken() async {
    guard isOn else { return }
    // (what couldn't go is found again next time, as it isn't marked as sent)
    _ = try? await send()
  }

  // MARK: Sending

  private func stop() {
    sending?.cancel()
    sending = nil
    again = false
  }

  /// One lot at a time. Asked for again meanwhile, it looks once more before it's finished.
  private func send() async throws -> Int {
    if let sending {
      again = true
      return try await sending.value
    }
    let task = Task { try await self.rounds() }
    sending = task
    holdOn()
    defer {
      if sending == task { sending = nil }
      if sending == nil { letGo() }
    }
    return try await task.value
  }

  private func rounds() async throws -> Int {
    var count = 0
    repeat {
      again = false
      count += try await round()
    } while again && !Task.isCancelled
    return count
  }

  private func round() async throws -> Int {
    guard let key = current else { throw HealthFault.noPass }
    let now = Date(), calendar = HealthDays.calendar
    var sent = lastSent()
    let first = calendar.date(byAdding: .day, value: 1 - sent.span(now: now, calendar: calendar), to: calendar.startOfDay(for: now)) ?? now
    // (from a day earlier, so the first night is whole)
    let found = try await gather(from: calendar.date(byAdding: .day, value: -1, to: first) ?? first)
    let days = sent.new(HealthDays.days(found, from: first, to: now, calendar: calendar), key: key.key)

    // Is this iPhone still signed in? If not, nothing is sent and Health stops.
    if !days.isEmpty {
      do { _ = try await api.get("/v2/me", as: Signed.self) } catch ApiFault.signedOut { turnOff(); throw HealthFault.noPass }
    }
    for day in days {
      try Task.checkCancellation()
      guard current == key else { throw HealthFault.noPass }
      do {
        try await api.give(day, to: Self.connection, key: key.key)
      } catch ApiFault.refused(status: let status, code: _, message: _) {
        // 401: the key has been ended or replaced. 400 and 413: this day can't be read, and won't be next time either.
        if status == 401, current == key { turnOff(); NotificationCenter.default.post(name: Here.changed, object: nil) }
        guard status == 400 || status == 413 else { throw HealthFault.failed }
      }
      guard current == key else { throw HealthFault.noPass }
      sent.keep(day, key: key.key)
      keep(sent)
    }
    guard current == key else { throw HealthFault.noPass }
    sent.through = now
    if let old = calendar.date(byAdding: .day, value: -HealthDays.first - 5, to: now) { sent.forget(before: HealthDays.day(of: old, calendar: calendar)) }
    keep(sent)
    return days.count
  }

  /// Nothing in the answer is needed, only that there was one.
  private struct Signed: Decodable {}

  // MARK: What's been sent

  private func lastSent() -> HealthSent {
    guard let bytes = UserDefaults.standard.data(forKey: Self.kept), let sent = try? JSONDecoder().decode(HealthSent.self, from: bytes) else { return HealthSent() }
    return sent
  }

  private func keep(_ sent: HealthSent?) {
    if let sent, let bytes = try? JSONEncoder().encode(sent) { UserDefaults.standard.set(bytes, forKey: Self.kept) } else { UserDefaults.standard.removeObject(forKey: Self.kept) }
  }

  // MARK: Time to finish

  private func holdOn() {
    guard time == .invalid else { return }
    time = UIApplication.shared.beginBackgroundTask(withName: "Health") {
      MainActor.assumeIsolated {
        HealthHands.shared.stop()
        HealthHands.shared.letGo()
      }
    }
  }

  private func letGo() {
    guard time != .invalid else { return }
    UIApplication.shared.endBackgroundTask(time)
    time = .invalid
  }

  // MARK: Reading

  private func gather(from: Date) async throws -> HealthFound {
    var found = HealthFound()
    let asleep = Set(HKCategoryValueSleepAnalysis.allAsleepValues.map(\.rawValue))
    found.asleep = try await Self.samples(HKCategoryType(.sleepAnalysis), from: from, in: store)
      .compactMap { $0 as? HKCategorySample }
      .filter { asleep.contains($0.value) }
      .map { DateInterval(start: $0.startDate, end: $0.endDate) }
    found.resting = try await readings(.restingHeartRate, in: HKUnit.count().unitDivided(by: .minute()), from: from)
    found.variability = try await readings(.heartRateVariabilitySDNN, in: .secondUnit(with: .milli), from: from)
    found.workouts = try await Self.samples(HKObjectType.workoutType(), from: from, in: store)
      .compactMap { $0 as? HKWorkout }
      .map { HealthFound.Session(at: $0.startDate, workout: Self.written($0)) }
    return found
  }

  private func readings(_ id: HKQuantityTypeIdentifier, in unit: HKUnit, from: Date) async throws -> [HealthFound.Reading] {
    try await Self.samples(HKQuantityType(id), from: from, in: store)
      .compactMap { $0 as? HKQuantitySample }
      .map { HealthFound.Reading(at: $0.startDate, value: $0.quantity.doubleValue(for: unit)) }
  }

  private nonisolated static func samples(_ type: HKSampleType, from: Date, in store: HKHealthStore) async throws -> [HKSample] {
    try await withCheckedThrowingContinuation { (next: CheckedContinuation<[HKSample], Error>) in
      let since = HKQuery.predicateForSamples(withStart: from, end: nil, options: [])
      let query = HKSampleQuery(sampleType: type, predicate: since, limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, found, error in
        if let found { next.resume(returning: found) } else { next.resume(throwing: error ?? HealthFault.failed) }
      }
      store.execute(query)
    }
  }

  private nonisolated static func written(_ workout: HKWorkout) -> HealthWorkout {
    let beats = workout.statistics(for: HKQuantityType(.heartRate))?.averageQuantity()?.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
    var metres: Double?
    for id in [HKQuantityTypeIdentifier.distanceCycling, .distanceSwimming, .distanceWalkingRunning] where metres == nil {
      metres = workout.statistics(for: HKQuantityType(id))?.sumQuantity()?.doubleValue(for: .meter())
    }
    return HealthWorkout(
      name: HealthDays.name(sport(workout.workoutActivityType), indoor: workout.metadata?[HKMetadataKeyIndoorWorkout] as? Bool),
      start: HealthDays.instant(workout.startDate),
      end: HealthDays.instant(workout.endDate),
      distance: metres.flatMap { $0 >= 1 ? HealthWorkout.Distance(qty: $0.rounded(), units: "m") : nil },
      heart: beats?.rounded()
    )
  }

  /// The first few hold a word the connection knows a sport by. The rest are named, and kept as other exercise.
  private nonisolated static func sport(_ type: HKWorkoutActivityType) -> String {
    switch type {
    case .cycling: return "Cycling"
    case .handCycling: return "Hand Cycling"
    case .running: return "Running"
    case .wheelchairRunPace: return "Wheelchair Running"
    case .swimming: return "Swimming"
    case .walking: return "Walking"
    case .wheelchairWalkPace: return "Wheelchair Walking"
    case .hiking: return "Hiking"
    case .traditionalStrengthTraining: return "Strength Training"
    case .functionalStrengthTraining: return "Functional Strength Training"
    case .coreTraining: return "Core Training"
    case .highIntensityIntervalTraining: return "HIIT"
    case .yoga: return "Yoga"
    case .pilates: return "Pilates"
    case .rowing: return "Rowing"
    case .elliptical: return "Elliptical"
    case .stairClimbing: return "Stair Climbing"
    case .flexibility: return "Stretching"
    case .climbing: return "Climbing"
    case .tennis: return "Tennis"
    case .badminton: return "Badminton"
    case .squash: return "Squash"
    case .soccer: return "Football"
    case .rugby: return "Rugby"
    case .cricket: return "Cricket"
    case .basketball: return "Basketball"
    case .golf: return "Golf"
    case .boxing: return "Boxing"
    case .martialArts: return "Martial Arts"
    case .cardioDance, .socialDance: return "Dance"
    case .downhillSkiing, .crossCountrySkiing: return "Skiing"
    case .snowboarding: return "Snowboarding"
    case .paddleSports: return "Paddling"
    case .sailing: return "Sailing"
    case .surfingSports: return "Surfing"
    default: return "Workout"
    }
  }
}
