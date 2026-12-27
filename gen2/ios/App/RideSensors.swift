// Heart rate, power and cadence from the sensors themselves, over Bluetooth. Someone chooses each once, from a list; after that
// it’s joined whenever a ride begins, and again by itself whenever it comes back near. Only ever listened to.
import CoreBluetooth
import Foundation

@MainActor final class RideSensors: NSObject {
  static let shared = RideSensors()

  /// One they chose. The newest is first, and wins where two give the same.
  private struct Known: Codable, Equatable {
    let id: UUID
    var name: String
    var gives: [String]
  }
  private struct Said { let value: Double, at: ContinuousClock.Instant }

  private static let kept = "ride.sensors"
  /// Seconds: how long it looks after being asked, how long an answer may wait for something new, and how long a reading’s true for.
  private static let looks = 20.0, waits = 4.0, fresh = 5.0
  private static let most = 20

  private var central: CBCentralManager?
  /// By whose they are. Two people may use this phone, and neither sees or rides with the other’s.
  private var known: [String: [Known]] = (UserDefaults.standard.data(forKey: RideSensors.kept).flatMap { try? JSONDecoder().decode([String: [Known]].self, from: $0) }) ?? [:]
  private var near: [UUID: Known] = [:]
  private var held: [UUID: CBPeripheral] = [:]
  private var said: [UUID: [String: Said]] = [:]
  private var cranks: [UUID: RideCrank] = [:]
  /// whose ride is on, and who has their list open
  private var riding: String?
  private var asking: String?
  private var until: ContinuousClock.Instant?
  private var changes = 0
  private let start = ContinuousClock.now

  private override init() { super.init() }

  // MARK: What the page asks

  /// What’s near, and what they chose before. iOS asks them about Bluetooth the first time. It goes on looking for a while, and
  /// answers when there’s something new or it has waited long enough, so the page asks again for as long as its list is open.
  func find(for account: String) async throws -> [String: Any] {
    try await ready()
    asking = account
    until = ContinuousClock.now + .seconds(Self.looks)
    central?.scanForPeripherals(withServices: RideService.allCases.map { CBUUID(string: $0.rawValue) })
    join()
    let was = changes, end = ContinuousClock.now + .seconds(Self.waits)
    while changes == was, ContinuousClock.now < end { try? await Task.sleep(for: .milliseconds(200)) }
    rest(after: Self.looks)
    return words(account)
  }

  func use(_ id: UUID, for account: String) async throws -> [String: Any] {
    try await ready()
    let had = known[account] ?? []
    guard let one = near[id] ?? had.first(where: { $0.id == id }) else { throw BridgeCode.failed }
    known[account] = Array(([one] + had.filter { $0.id != id }).prefix(Self.most))
    asking = account
    keep()
    // (asking for it is wanting to see it’s there, ride or no ride)
    until = ContinuousClock.now + .seconds(Self.looks)
    join()
    let end = ContinuousClock.now + .seconds(Self.waits * 2)
    while held[id]?.state != .connected, ContinuousClock.now < end { try? await Task.sleep(for: .milliseconds(200)) }
    rest(after: Self.looks)
    return words(account)
  }

  func forget(_ id: UUID, for account: String) -> [String: Any] {
    known[account]?.removeAll { $0.id == id }
    keep()
    leaveOthers()
    return words(account)
  }

  /// All of theirs, when they sign out: which sensors someone has is theirs too.
  func forget(_ account: String) {
    known[account] = nil
    if asking == account { asking = nil }
    keep()
    leaveOthers()
  }

  // MARK: For the recorder

  /// Never asks for anything: with no sensor chosen, there’s no question about Bluetooth.
  func begin(_ account: String) {
    riding = account
    guard !wanted.isEmpty else { return }
    if central == nil { central = CBCentralManager(delegate: self, queue: nil) } else { join() }
  }

  func stop() {
    riding = nil
    asking = nil
    until = nil
    central?.stopScan()
    Array(held.keys).forEach(leave)
  }

  /// What they say now, into a reading.
  func put(into reading: inout RideReading) {
    reading.hr = now("hr")
    reading.pwr = now("pwr")
    reading.cad = now("cad")
  }

  private func now(_ what: String) -> Double? {
    let since = ContinuousClock.now - .seconds(Self.fresh)
    return riding.flatMap { known[$0] }?.lazy.compactMap { self.said[$0.id]?[what] }.first { $0.at > since }?.value
  }

  // MARK: How

  private func ready() async throws {
    if central == nil { central = CBCentralManager(delegate: self, queue: nil) }
    // (as long as it takes them to answer iOS’s question)
    while CBCentralManager.authorization == .notDetermined { try? await Task.sleep(for: .milliseconds(200)) }
    guard CBCentralManager.authorization == .allowedAlways else { throw BridgeCode.blocked }
    for _ in 0..<25 where central?.state == .unknown || central?.state == .resetting { try? await Task.sleep(for: .milliseconds(200)) }
    guard central?.state == .poweredOn else { throw BridgeCode.off }
  }

  /// The sensors of whoever’s ride is on, and of whoever has their list open.
  private var wanted: [UUID] { Set([riding, asking].compactMap { $0 }).flatMap { known[$0] ?? [] }.map(\.id) }

  /// iOS keeps asking for one that isn’t there until it is, however long that takes.
  private func join() {
    guard let central, central.state == .poweredOn else { return }
    let away = wanted.filter { held[$0] == nil }
    for one in central.retrievePeripherals(withIdentifiers: away) { hold(one) }
    for one in held.values where one.state == .disconnected { central.connect(one) }
  }

  private func hold(_ one: CBPeripheral) {
    one.delegate = self
    held[one.identifier] = one
  }

  private func leave(_ id: UUID) {
    if let one = held.removeValue(forKey: id) { central?.cancelPeripheralConnection(one) }
    said[id] = nil
    cranks[id] = nil
    changes += 1
  }

  private func leaveOthers() {
    let those = Set(wanted)
    held.keys.filter { !those.contains($0) }.forEach(leave)
  }

  /// Stops looking once nobody has asked for a while, and lets go of what isn’t in a ride.
  private func rest(after seconds: Double) {
    Task { [weak self] in
      try? await Task.sleep(for: .seconds(seconds + 1))
      guard let self, let until = self.until, ContinuousClock.now >= until else { return }
      self.until = nil
      self.central?.stopScan()
      self.near = [:]
      self.asking = nil
      self.leaveOthers()
    }
  }

  private func keep() {
    changes += 1
    UserDefaults.standard.set(try? JSONEncoder().encode(known), forKey: Self.kept)
  }

  private func words(_ account: String) -> [String: Any] {
    let theirs = known[account] ?? [], all = theirs + near.values.filter { one in !theirs.contains { $0.id == one.id } }.sorted { ($0.name, $0.id.uuidString) < ($1.name, $1.id.uuidString) }
    return [
      "sensors": all.map { one -> [String: Any] in
        let state = held[one.id]?.state == .connected ? "on" : near[one.id] != nil ? "found" : "away"
        return ["id": one.id.uuidString.lowercased(), "name": one.name, "gives": one.gives, "state": state]
      }
    ]
  }

  /// `gives` is a list each time, in the page’s order.
  private func learn(_ id: UUID, name: String?, gives: Set<String>) {
    let order = ["hr", "pwr", "cad"]
    func better(_ was: Known) -> Known {
      var one = was
      if let name, !name.isEmpty { one.name = String(name.prefix(60)) }
      one.gives = order.filter { gives.contains($0) || was.gives.contains($0) }
      return one
    }
    let now = known.mapValues { $0.map { $0.id == id ? better($0) : $0 } }
    if now != known {
      known = now
      keep()
    }
    if let one = near[id], better(one) != one {
      near[id] = better(one)
      changes += 1
    }
  }
}

// (Its queue is the main one, as is everything here.)
extension RideSensors: CBCentralManagerDelegate, CBPeripheralDelegate {
  nonisolated func centralManagerDidUpdateState(_ central: CBCentralManager) {
    MainActor.assumeIsolated {
      changes += 1
      if central.state == .poweredOn { return join() }
      said = [:]
      // (anything but switched off, and iOS has forgotten every one it gave: they’re asked for again)
      if central.state != .poweredOff { held = [:] }
    }
  }

  nonisolated func centralManager(_ central: CBCentralManager, didDiscover one: CBPeripheral, advertisementData data: [String: Any], rssi: NSNumber) {
    MainActor.assumeIsolated {
      let services = (data[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID] ?? []).compactMap { RideService(rawValue: $0.uuidString) }
      let name = data[CBAdvertisementDataLocalNameKey] as? String ?? one.name ?? "Sensor"
      if near[one.identifier] == nil {
        near[one.identifier] = Known(id: one.identifier, name: String(name.prefix(60)), gives: [])
        changes += 1
      }
      learn(one.identifier, name: name, gives: Set(services.map(\.gives)))
    }
  }

  nonisolated func centralManager(_ central: CBCentralManager, didConnect one: CBPeripheral) {
    MainActor.assumeIsolated {
      changes += 1
      one.discoverServices(RideService.allCases.map { CBUUID(string: $0.rawValue) })
    }
  }

  nonisolated func centralManager(_ central: CBCentralManager, didFailToConnect one: CBPeripheral, error: Error?) { gone(one) }
  nonisolated func centralManager(_ central: CBCentralManager, didDisconnectPeripheral one: CBPeripheral, error: Error?) { gone(one) }

  nonisolated private func gone(_ one: CBPeripheral) {
    MainActor.assumeIsolated {
      said[one.identifier] = nil
      cranks[one.identifier] = nil
      changes += 1
      if held[one.identifier] != nil { central?.connect(one) }
    }
  }

  nonisolated func peripheral(_ one: CBPeripheral, didDiscoverServices error: Error?) {
    for service in one.services ?? [] {
      guard let kind = RideService(rawValue: service.uuid.uuidString) else { continue }
      one.discoverCharacteristics([CBUUID(string: kind.says)], for: service)
    }
  }

  nonisolated func peripheral(_ one: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
    guard let kind = RideService(rawValue: service.uuid.uuidString) else { return }
    for what in service.characteristics ?? [] where what.uuid.uuidString == kind.says { one.setNotifyValue(true, for: what) }
    // (a speed sensor is a cadence one to Bluetooth, so that’s only believed once it has counted a turn)
    if kind != .cadence { MainActor.assumeIsolated { learn(one.identifier, name: one.name, gives: [kind.gives]) } }
  }

  nonisolated func peripheral(_ one: CBPeripheral, didUpdateValueFor what: CBCharacteristic, error: Error?) {
    guard let kind = RideService.allCases.first(where: { $0.says == what.uuid.uuidString }), let data = what.value, let beat = RideBeat.read(kind, data) else { return }
    MainActor.assumeIsolated {
      let id = one.identifier, at = ContinuousClock.now
      guard held[id] != nil else { return }
      if let hr = beat.hr { said[id, default: [:]]["hr"] = Said(value: hr, at: at) }
      if let pwr = beat.pwr { said[id, default: [:]]["pwr"] = Said(value: pwr, at: at) }
      guard beat.turns != nil else { return }
      let ms = Double((at - start) / .milliseconds(1))
      if let cad = cranks[id, default: RideCrank()].take(beat, at: ms) {
        said[id, default: [:]]["cad"] = Said(value: cad, at: at)
        learn(id, name: nil, gives: ["cad"])
      }
    }
  }
}
