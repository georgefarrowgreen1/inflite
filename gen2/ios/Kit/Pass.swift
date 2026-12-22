import Foundation

/// A personal token with only what the widgets and sharing need. The page makes it, and it ends with this phone’s sign-in.
struct Pass: Codable, Equatable {
  let account: String
  let id: String
  let token: String
  let expires: Date
}

/// Apple Health’s own key: it can send to one connection and do nothing else.
struct HealthKey: Codable, Equatable {
  let account: String
  let key: String
}

/// What opens this phone’s notifications: 32 bytes, 65 and 16.
struct NoticeKeys: Codable, Equatable {
  let privateKey: Data
  let publicKey: Data
  let auth: Data
}

extension Vault {
  var pass: Pass? { held(.pass) }
  var healthKey: HealthKey? { held(.health) }
  var noticeKeys: NoticeKeys? { held(.notices) }

  @discardableResult func keep(_ pass: Pass) -> Bool { hold(.pass, pass) }
  @discardableResult func keep(_ key: HealthKey) -> Bool { hold(.health, key) }
  @discardableResult func keep(_ keys: NoticeKeys) -> Bool { hold(.notices, keys) }

  private func held<Value: Decodable>(_ name: VaultName) -> Value? {
    guard let data = read(name) else { return nil }
    return try? JSONDecoder.inflite.decode(Value.self, from: data)
  }

  private func hold<Value: Encodable>(_ name: VaultName, _ value: Value) -> Bool {
    guard let data = try? JSONEncoder.inflite.encode(value) else { return false }
    return write(name, data)
  }
}
