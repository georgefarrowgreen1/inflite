// What Trainer.swift finds in place of Bluetooth and the rest of the app when it’s tried here: the names it asks for, so that the very file the app has is
// what’s tested. (Something made in this target comes before one of the same name that’s imported.) And a trainer on the other end of it, which keeps
// whatever it was last told until it’s told otherwise, as real ones do.
import CoreBluetooth
import Foundation
import UIKit

// MARK: Bluetooth

/// A moment later and never at once, as with the real ones.
private func soon(_ then: @escaping () -> Void) { DispatchQueue.main.asyncAfter(deadline: .now() + 0.002, execute: then) }

final class CBCharacteristic {
  let uuid: CBUUID
  fileprivate(set) var value: Data?
  init(_ id: String) { uuid = CBUUID(string: id) }
}
final class CBService {
  let uuid = CBUUID(string: TrainerSums.service)
  var characteristics: [CBCharacteristic]?
}

protocol CBCentralManagerDelegate: AnyObject {
  func centralManagerDidUpdateState(_ central: CBCentralManager)
  func centralManager(_ central: CBCentralManager, didConnect one: CBPeripheral)
  func centralManager(_ central: CBCentralManager, didDisconnectPeripheral one: CBPeripheral, error: Error?)
}
protocol CBPeripheralDelegate: AnyObject {
  func peripheral(_ one: CBPeripheral, didDiscoverServices error: Error?)
  func peripheral(_ one: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?)
  func peripheral(_ one: CBPeripheral, didUpdateNotificationStateFor what: CBCharacteristic, error: Error?)
  func peripheral(_ one: CBPeripheral, didUpdateValueFor what: CBCharacteristic, error: Error?)
}

final class CBCentralManager {
  enum May { case notDetermined, allowedAlways, denied }
  enum State { case unknown, resetting, poweredOff, poweredOn }
  static var authorization = May.allowedAlways
  /// The one trainer there is.
  static var bike: CBPeripheral?

  private(set) var state = State.unknown
  private(set) var isScanning = false
  weak var delegate: CBCentralManagerDelegate?

  init(delegate: CBCentralManagerDelegate, queue: DispatchQueue?, options: [String: Any]) {
    self.delegate = delegate
    soon {
      self.state = .poweredOn
      self.delegate?.centralManagerDidUpdateState(self)
    }
  }
  func scanForPeripherals(withServices: [CBUUID]?) { isScanning = true }
  func stopScan() { isScanning = false }
  func retrievePeripherals(withIdentifiers ids: [UUID]) -> [CBPeripheral] { [Self.bike].compactMap { $0 }.filter { ids.contains($0.identifier) } }
  func connect(_ one: CBPeripheral) {
    one.wantedBy = self
    one.comes()
  }
  func cancelPeripheralConnection(_ one: CBPeripheral) {
    one.wantedBy = nil
    one.goes()
  }
}

/// The trainer itself. What it’s told is kept in `told`, and what it’s holding in `has`.
final class CBPeripheral {
  enum State { case disconnected, connecting, connected }
  enum Write { case withResponse, withoutResponse }
  let identifier = UUID()
  let name: String? = "Kestrel 5"
  private(set) var state = State.disconnected
  private(set) var services: [CBService]?
  weak var delegate: CBPeripheralDelegate?
  /// whoever’s asked iOS for it, and is asked again as soon as it’s there
  fileprivate weak var wantedBy: CBCentralManager?
  private weak var by: CBCentralManager?

  /// Watts it’s holding, or nil for nothing.
  private(set) var has: Double?
  private(set) var told: [String] = []
  /// It hears, and does and says nothing.
  var isMute = false
  /// It’s switched on and near enough.
  var isNear = true { didSet { if isNear { comes() } else { goes() } } }
  /// Something else has it, and it refuses us.
  var isTaken = false
  let least: UInt8
  private let all = [TrainerSums.data, TrainerSums.point, TrainerSums.range, TrainerSums.features, TrainerSums.status].map { CBCharacteristic($0) }

  init(least: UInt8 = 0, has: Double? = nil) {
    self.least = least
    self.has = has
  }

  fileprivate func comes() {
    soon {
      guard self.isNear, self.state == .disconnected, let by = self.wantedBy else { return }
      self.by = by
      self.state = .connected
      self.told.append("joined")
      by.delegate?.centralManager(by, didConnect: self)
    }
  }
  fileprivate func goes() {
    soon {
      guard self.state == .connected else { return }
      self.state = .disconnected
      self.told.append("left")
      if let by = self.by { by.delegate?.centralManager(by, didDisconnectPeripheral: self, error: nil) }
    }
  }

  func discoverServices(_ ids: [CBUUID]?) {
    let one = CBService()
    services = [one]
    soon { self.delegate?.peripheral(self, didDiscoverServices: nil) }
  }
  func discoverCharacteristics(_ ids: [CBUUID]?, for service: CBService) {
    service.characteristics = all
    soon { self.delegate?.peripheral(self, didDiscoverCharacteristicsFor: service, error: nil) }
  }
  func setNotifyValue(_ on: Bool, for what: CBCharacteristic) { soon { self.delegate?.peripheral(self, didUpdateNotificationStateFor: what, error: nil) } }
  func readValue(for what: CBCharacteristic) {
    says(what.uuid.uuidString, what.uuid.uuidString == TrainerSums.range ? [least, 0, 0xDC, 0x05, 1, 0] : [0x02, 0x40, 0, 0, 0x08, 0x20, 0, 0])
  }
  private func says(_ id: String, _ bytes: [UInt8]) {
    guard let what = all.first(where: { $0.uuid.uuidString == id }) else { return }
    soon {
      what.value = Data(bytes)
      self.delegate?.peripheral(self, didUpdateValueFor: what, error: nil)
    }
  }

  /// What it says of them, as it does each second.
  func hears(watts: UInt8, turns: UInt8) { if state == .connected { says(TrainerSums.data, [0x45, 0, turns * 2, 0, watts, 0]) } }
  /// What it says of itself.
  func turns(_ what: UInt8) { says(TrainerSums.status, [what]) }

  func writeValue(_ data: Data, for what: CBCharacteristic, type: Write) {
    let b = [UInt8](data)
    guard state == .connected else { return }
    func answer(_ code: UInt8, _ word: String) {
      told.append(word)
      soon { if !self.isMute { self.says(TrainerSums.point, [0x80, b[0], code]) } }
    }
    if isMute { return told.append("(not heard)") }
    if isTaken { return answer(5, "refused") }
    switch b[0] {
    case 0x00: answer(1, "take")
    case 0x07: answer(1, "start")
    case 0x08: answer(1, "stop")
    case 0x11:
      has = nil
      answer(1, "flat")
    default:
      let watts = Double(UInt16(b[1]) | UInt16(b[2]) << 8)
      guard watts >= Double(least) else { return answer(3, "refused \(Int(watts))") }
      has = watts
      answer(1, "\(Int(watts)) W")
    }
  }
  func forgetTold() { told = [] }
}

// MARK: The rest of the app

final class UIApplication {
  static let shared = UIApplication()
  static let didEnterBackgroundNotification = Notification.Name("pretend.back"), willEnterForegroundNotification = Notification.Name("pretend.front")
  func beginBackgroundTask(withName: String?, expirationHandler: (() -> Void)?) -> UIBackgroundTaskIdentifier { UIBackgroundTaskIdentifier(rawValue: 7) }
  func endBackgroundTask(_ one: UIBackgroundTaskIdentifier) {}
}

@MainActor final class Web {
  struct View { var url: URL? }
  static let shared = Web()
  var listening = true
  var view = View()
  func tell(_ what: FromApp) {}
}

@MainActor final class RideSensors {
  static let shared = RideSensors()
  func begin(_ account: String) {}
  func stop() {}
  func put(into reading: inout RideReading) {}
}

@MainActor final class RideRecorder {
  static let shared = RideRecorder()
  var hasRide = false
  func look() -> RideNow? { nil }
}
