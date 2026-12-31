import Foundation
import Security

/// What the app holds that nobody else may read.
enum VaultName: String, CaseIterable { case pass, health, notices, show }

protocol Vault {
  func read(_ name: VaultName) -> Data?
  @discardableResult func write(_ name: VaultName, _ data: Data) -> Bool
  func remove(_ name: VaultName)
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
    var q = query(name)
    q[kSecReturnData as String] = true
    q[kSecMatchLimit as String] = kSecMatchLimitOne
    var found: CFTypeRef?
    guard SecItemCopyMatching(q as CFDictionary, &found) == errSecSuccess else { return nil }
    return found as? Data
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
  init() {}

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
