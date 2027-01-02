import MetricKit
import QuartzCore
import UIKit

/// How fast the app is on this iPhone. It only looks while a finger’s down and for a moment after, or while pages move, so that looking costs next
/// to nothing. It’s kept on this phone for a week, and goes nowhere unless they copy it (Settings, This iPhone).
@MainActor final class Nimble: NSObject {
  static let shared = Nimble()

  private static let kept = "pace.days"
  private var days: [PaceDay] = (UserDefaults.standard.data(forKey: Nimble.kept).flatMap { try? JSONDecoder().decode([PaceDay].self, from: $0) }) ?? []
  /// When this opening began. Nil once it’s been in the background, or where iOS got it ready before anyone pressed it.
  private var began: Date? = Nimble.pressed()
  private var hasOpened = false
  private var hasReady = false

  private var link: CADisplayLink?
  private var due = 0.0
  private var until = 0.0
  private var finger = false
  private weak var window: UIWindow?

  func begin() {
    MXMetricManager.shared.add(self)
    NotificationCenter.default.addObserver(self, selector: #selector(away), name: UIApplication.didEnterBackgroundNotification, object: nil)
  }

  // MARK: - Opening

  /// Something of InFlite’s is on the screen.
  func opened() {
    guard !hasOpened else { return }
    hasOpened = true
    // (once it’s been drawn, and not as it’s asked for)
    DispatchQueue.main.async { if let ms = self.since() { self.today { $0.opens.append(ms) } } }
  }
  /// The page under it can be used.
  func ready() {
    guard !hasReady else { return }
    hasReady = true
    if let ms = since() { today { $0.readies.append(ms) } }
  }
  private func since() -> Double? {
    guard let began else { return nil }
    let ms = Date().timeIntervalSince(began) * 1000
    return ms > 0 && ms < 60_000 ? ms : nil
  }
  private static func pressed() -> Date? {
    guard ProcessInfo.processInfo.environment["ActivePrewarm"] != "1" else { return nil }
    var its = kinfo_proc(), size = MemoryLayout<kinfo_proc>.stride, which = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
    guard sysctl(&which, 4, &its, &size, nil, 0) == 0 else { return nil }
    let at = its.kp_proc.p_starttime
    return Date(timeIntervalSince1970: Double(at.tv_sec) + Double(at.tv_usec) / 1e6)
  }

  // MARK: - Moving

  /// Notices when a finger’s down, anywhere.
  func watch(_ window: UIWindow?) {
    guard let window, window !== self.window else { return }
    self.window = window
    let its = ValleyFinger()
    its.down = { [weak self] down in
      self?.finger = down
      self?.moves()
    }
    its.touched = { LastPress.touched($0) }
    window.addGestureRecognizer(its)
  }
  /// Something moves now, and will for a moment.
  func moves() {
    until = CACurrentMediaTime() + 1.2
    guard link == nil else { return }
    due = 0
    let link = CADisplayLink(target: self, selector: #selector(tick))
    // (as fast as the screen goes: it’s what’s asked of everything else)
    let most = Float(window?.screen.maximumFramesPerSecond ?? 60)
    link.preferredFrameRateRange = CAFrameRateRange(minimum: min(60, most), maximum: most, preferred: most)
    link.add(to: .main, forMode: .common)
    self.link = link
  }
  @objc private func tick(_ link: CADisplayLink) {
    let now = link.timestamp, each = link.targetTimestamp - link.timestamp
    if due > 0 {
      // (a change of rate isn’t being late, so only a whole one missed is)
      let late = now - due > each * 0.5 ? now - due : 0
      add(ms: (now - last) * 1000, late: late * 1000)
    }
    last = now
    due = link.targetTimestamp
    if !finger, now > until { stop() }
  }
  private var last = 0.0
  private var some = PaceDay.Page()
  private var shape = ""
  private func add(ms: Double, late: Double) {
    let its = PaceSums.shape(Native.shared.path)
    if its != shape { put() }
    shape = its
    some.ms += ms
    some.late += late
    some.longest = max(some.longest, late)
    if late > 250 { some.stops += 1 }
  }
  private func put() {
    let its = some, at = shape
    some = PaceDay.Page()
    guard its.ms > 0, !at.isEmpty else { return }
    today { day in
      var sum = day.pages[at] ?? PaceDay.Page()
      sum.ms += its.ms
      sum.late += its.late
      sum.longest = max(sum.longest, its.longest)
      sum.stops += its.stops
      day.pages[at] = sum
    }
  }
  private func stop() {
    link?.invalidate()
    link = nil
    put()
  }

  // MARK: - Keeping it

  @objc private func away() {
    began = nil
    finger = false
    stop()
    if let data = try? JSONEncoder().encode(days) { UserDefaults.standard.set(data, forKey: Self.kept) }
  }
  private static func name(_ date: Date) -> String {
    let its = Calendar.current.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", its.year ?? 0, its.month ?? 0, its.day ?? 0)
  }
  private func today(_ change: (inout PaceDay) -> Void) { on(Self.name(Date()), change) }
  private func on(_ day: String, _ change: (inout PaceDay) -> Void) {
    if !days.contains(where: { $0.day == day }) { days = Array((days + [PaceDay(day: day)]).sorted { $0.day < $1.day }.suffix(7)) }
    if let at = days.firstIndex(where: { $0.day == day }) { change(&days[at]) }
  }

  /// `more`: what only the web page knows, such as how large Astra’s drawn, copied after the rest.
  func says(copy: Bool, more: String? = nil) -> String {
    put()
    if copy {
      var its = utsname()
      uname(&its)
      let model = withUnsafeBytes(of: &its.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
      let told = PaceSums.report(days, on: "\(Settings.version) (\(Settings.build)), \(model), iOS \(UIDevice.current.systemVersion)")
      var all = [told] + ValleyStage.shared.says + RideCuts.says + FrameCounts.says
      if let more { all.append(more) }
      UIPasteboard.general.string = all.joined(separator: "\n")
    }
    return PaceSums.says(days)
  }
  fileprivate func apple(_ day: String, front: Double, work: Double, draws: Double) {
    on(day) {
      $0.front = ($0.front ?? 0) + front
      $0.work = ($0.work ?? 0) + work
      $0.draws = ($0.draws ?? 0) + draws
    }
  }
}

extension Nimble: MXMetricManagerSubscriber {
  /// Once a day at most, of the day before.
  nonisolated func didReceive(_ payloads: [MXMetricPayload]) {
    for its in payloads {
      let front = its.applicationTimeMetrics?.cumulativeForegroundTime.converted(to: .seconds).value ?? 0
      let work = its.cpuMetrics?.cumulativeCPUTime.converted(to: .seconds).value ?? 0, draws = its.gpuMetrics?.cumulativeGPUTime.converted(to: .seconds).value ?? 0
      let began = its.timeStampBegin
      Task { @MainActor in Nimble.shared.apple(Nimble.name(began), front: front, work: work, draws: draws) }
    }
  }
}
