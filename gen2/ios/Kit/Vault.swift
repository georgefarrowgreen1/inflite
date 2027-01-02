import Foundation
import Security

/// What the app holds that nobody else may read.
enum VaultName: String, CaseIterable { case pass, health, notices, show, lock }

/// What came of looking for one. `read` can’t tell one that isn’t there from one that can’t be read, and for a lock it’s everything.
enum VaultSeen: Equatable { case none, unreadable, data(Data) }

protocol Vault {
  func read(_ name: VaultName) -> Data?
  @discardableResult func write(_ name: VaultName, _ data: Data) -> Bool
  func remove(_ name: VaultName)
  func look(_ name: VaultName) -> VaultSeen
}

/// The iPhone’s keychain, in the one group the app and its extensions share. It’s the only group in each one’s
/// entitlements, so no query names it. Nothing in it leaves this phone, and it can be read once the phone has been
/// unlocked since it started: widgets and Health need it while the phone is locked.
struct Keychain: Vault {
  init() {}

  private func query(_ name: VaultName) -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "inflite", kSecAttrAccount as String: name.rawValue]
  }

  func read(_ name: VaultName) -> Data? {
    guard case .data(let data) = look(name) else { return nil }
    return data
  }

  func look(_ name: VaultName) -> VaultSeen {
    var q = query(name)
    q[kSecReturnData as String] = true
    q[kSecMatchLimit as String] = kSecMatchLimitOne
    var found: CFTypeRef?
    let came = SecItemCopyMatching(q as CFDictionary, &found)
    if came == errSecItemNotFound { return .none }
    guard came == errSecSuccess, let data = found as? Data else { return .unreadable }
    return .data(data)
  }

  @discardableResult func write(_ name: VaultName, _ data: Data) -> Bool {
    let new: [String: Any] = [
      kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
    ]
    let changed = SecItemUpdate(query(name) as CFDictionary, new as CFDictionary)
    if changed != errSecItemNotFound { return changed == errSecSuccess }
    return SecItemAdd(query(name).merging(new) { _, b in b } as CFDictionary, nil) == errSecSuccess
  }

  func remove(_ name: VaultName) { SecItemDelete(query(name) as CFDictionary) }
}

/// A pretend one, for tests.
final class MemoryVault: Vault {
  private var held: [VaultName: Data] = [:]
  private let lock = NSLock()
  /// As a keychain is before the phone’s first been unlocked.
  var isUnreadable = false
  init() {}

  func look(_ name: VaultName) -> VaultSeen { isUnreadable ? .unreadable : read(name).map(VaultSeen.data) ?? .none }

  func read(_ name: VaultName) -> Data? {
    lock.lock()
    defer { lock.unlock() }
    return held[name]
  }

  @discardableResult func write(_ name: VaultName, _ data: Data) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    held[name] = data
    return true
  }

  func remove(_ name: VaultName) {
    lock.lock()
    defer { lock.unlock() }
    held[name] = nil
  }
}
