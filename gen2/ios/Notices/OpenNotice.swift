// Opening a notification that was locked to this iPhone (RFC 8291, aes128gcm), as a browser would. Apple passes it on
// without being able to read it.
import CryptoKit
import Foundation

struct Notice: Codable, Equatable {
  let title: String
  let body: String?
  let url: String?
  let tag: String?
  /// which chat, and only on what was said there
  var chat: String?
  /// where to, and only on when to leave
  var place: String?
  /// what the service calls its sort: mail, chat, money, account… One from before doesn’t say
  var k: String?
}

extension Notice {
  /// (any of the last three that isn’t words is left out, rather than losing the whole of it)
  init(from decoder: Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    title = try box.decode(String.self, forKey: .title)
    body = try box.decodeIfPresent(String.self, forKey: .body)
    url = try box.decodeIfPresent(String.self, forKey: .url)
    tag = try box.decodeIfPresent(String.self, forKey: .tag)
    chat = try? box.decodeIfPresent(String.self, forKey: .chat)
    place = try? box.decodeIfPresent(String.self, forKey: .place)
    k = try? box.decodeIfPresent(String.self, forKey: .k)
  }
}

enum OpenNotice {
  /// It isn't one of ours, or it isn't for this iPhone.
  struct Unreadable: Error {}

  static func open(_ box: Data, keys: NoticeKeys) throws -> Notice {
    try JSONDecoder().decode(Notice.self, from: words(box, keys: keys))
  }

  /// What was locked. The box is: a salt (16), the size of a record (4), the length of the sender's key (1), the key, and one record.
  static func words(_ box: Data, keys: NoticeKeys) throws -> Data {
    let all = [UInt8](box)
    guard all.count > 21 else { throw Unreadable() }
    let salt = Data(all[0..<16]), record = all[16..<20].reduce(0) { $0 << 8 | Int($1) }, start = 21 + Int(all[20])
    // (a tag of 16 and at least the one byte that ends the words)
    guard all[20] == 65, all.count >= start + 17, all.count - start <= record else { throw Unreadable() }
    let theirs = Data(all[21..<start]), locked = Data(all[start..<(all.count - 16)]), tag = Data(all[(all.count - 16)...])

    let mine = try P256.KeyAgreement.PrivateKey(rawRepresentation: keys.privateKey)
    let shared = try mine.sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(x963Representation: theirs))
    let from = shared.hkdfDerivedSymmetricKey(using: SHA256.self, salt: keys.auth, sharedInfo: Data("WebPush: info\0".utf8) + keys.publicKey + theirs, outputByteCount: 32)
    let key = HKDF<SHA256>.deriveKey(inputKeyMaterial: from, salt: salt, info: Data("Content-Encoding: aes128gcm\0".utf8), outputByteCount: 16)
    let once = HKDF<SHA256>.deriveKey(inputKeyMaterial: from, salt: salt, info: Data("Content-Encoding: nonce\0".utf8), outputByteCount: 12).withUnsafeBytes { Data($0) }

    let opened = try AES.GCM.open(AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: once), ciphertext: locked, tag: tag), using: key)
    // The words, then a 2 to say this is the last record, then any number of zeros.
    guard let end = opened.lastIndex(where: { $0 != 0 }), opened[end] == 2 else { throw Unreadable() }
    return Data(opened[opened.startIndex..<end])
  }

  /// base64url, with or without its padding.
  static func bytes(_ text: String) -> Data? {
    var plain = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
    while plain.count % 4 != 0 { plain += "=" }
    return Data(base64Encoded: plain)
  }
}
