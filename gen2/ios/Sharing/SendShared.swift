// Sending what was shared: files first, then the task that links to them. It can stop anywhere and carry on later, from
// the share sheet or from the app.
import Foundation
import WidgetKit

enum SharedOutcome: Equatable {
  case sent
  /// no connection, or no time: the app sends it when it next can
  case waiting
  /// it can't be sent, and why
  case refused(String)
  case signedOut
}

enum SharedFault: Error {
  /// the file on the phone isn't what it was
  case unreadable
  /// it keeps going missing on the way
  case lost
}

/// Whether this process is sending already.
private actor SharedTurn {
  static let one = SharedTurn()
  private var taken = false
  func take() -> Bool {
    if taken { return false }
    taken = true
    return true
  }
  func give() { taken = false }
}

extension Sharing {
  // MARK: From the app

  /// Everything that's waiting and needs no sealing, oldest first. What InFlite wouldn’t take is left alone after that, unless it’s to be tried
  /// `again`. Those it won’t take now are answered, for somebody to be told.
  @discardableResult
  static func sendWaiting(again: Bool = false, api: Api = Api(), shelf: Shelf = Shelf(), vault: Vault = Keychain()) async -> [SharedThing] {
    guard await SharedTurn.one.take() else { return [] }
    tidy(shelf: shelf)
    var changed = false, no: [SharedThing] = []
    func refuse(_ id: UUID, _ why: String) { if let thing = change(id, shelf: shelf, { $0.refused = why }) { no.append(thing) } }
    all: for thing in things(shelf: shelf) {
      guard let account = vault.pass?.account else { break }
      // (never into someone else's InFlite)
      guard thing.account == account else { remove(thing.id, shelf: shelf); continue }
      guard thing.toSend, again || thing.refused == nil else { continue }
      do {
        try await send(thing.id, api: api, shelf: shelf)
        if thing.refused != nil { change(thing.id, shelf: shelf) { $0.refused = nil } }
        changed = true
      } catch ApiFault.refused(status: let status, code: _, message: let message) {
        // (one that InFlite did answer well, and couldn’t be read, is asked again under the same key)
        if status != 200 { refuse(thing.id, message) }
      } catch SharedFault.unreadable {
        refuse(thing.id, "This iPhone couldn’t read it any more.")
      } catch is SharedFault {
        refuse(thing.id, "It kept going missing on the way.")
      } catch {
        // signed out, no connection, or asked to wait: the rest would fare no better
        break all
      }
    }
    await SharedTurn.one.give()
    if changed { refreshWidgets() }
    return no
  }

  /// A task may belong in Next up. (There are no widgets to refresh where the app isn't, as in tests.)
  static func refreshWidgets() {
    guard Bundle.main.object(forInfoDictionaryKey: "IFAppBundle") != nil else { return }
    Shelf().stir()
    WidgetCenter.shared.reloadAllTimelines()
  }

  // MARK: From the share sheet

  /// Whether the share sheet should try at all.
  static func goesAtOnce(_ thing: SharedThing) -> Bool { thing.toSend && thing.size <= atOnce }

  /// Tries for a while. What isn't finished stays for the app; what can't be sent is taken away, as the person is there to be told.
  static func sendSoon(_ id: UUID, within seconds: Double, api: Api = Api(), shelf: Shelf = Shelf()) async -> SharedOutcome {
    let outcome = await withTaskGroup(of: SharedOutcome.self, returning: SharedOutcome.self) { group in
      group.addTask {
        do {
          try await send(id, api: api, shelf: shelf)
          return .sent
        } catch ApiFault.refused(status: _, code: _, message: let message) {
          return .refused(message)
        } catch ApiFault.signedOut {
          return .signedOut
        } catch ApiFault.noPass {
          return .signedOut
        } catch {
          return .waiting
        }
      }
      group.addTask {
        try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
        return .waiting
      }
      let first = await group.next() ?? .waiting
      group.cancelAll()
      return first
    }
    if case .refused = outcome { remove(id, shelf: shelf) }
    if outcome == .sent { refreshWidgets() }
    return outcome
  }

  // MARK: One thing

  static func send(_ id: UUID, api: Api, shelf: Shelf) async throws {
    guard let before = Sharing.thing(id, shelf: shelf) else { return }
    for index in before.files.indices where before.files[index].item == nil { try await bring(index, of: id, api: api, shelf: shelf) }
    // (what's there now: the page may have sealed its words meanwhile, or someone signed out)
    guard let thing = Sharing.thing(id, shelf: shelf) else { return }
    if thing.place == .task {
      _ = try await api.post("/v2/items", NewSharedTask(thing), key: thing.key("task"), as: MadeItem.self)
      remove(id, shelf: shelf)
    } else if !thing.toSeal {
      remove(id, shelf: shelf)
    }
  }

  /// One file, from the beginning again if what was sent of it has gone.
  private static func bring(_ index: Int, of id: UUID, api: Api, shelf: Shelf) async throws {
    for _ in 0..<3 {
      do {
        try await carry(index, of: id, api: api, shelf: shelf)
        return
      } catch ApiFault.refused(status: let status, code: _, message: _) where status == 404 || status == 422 {
        change(id, shelf: shelf) { $0.files[index].startAgain() }
      }
    }
    throw SharedFault.lost
  }

  private static func carry(_ index: Int, of id: UUID, api: Api, shelf: Shelf) async throws {
    guard var thing = Sharing.thing(id, shelf: shelf), let folder = Sharing.folder(of: id, shelf: shelf) else { throw SharedFault.unreadable }
    if thing.files[index].upload == nil {
      let file = thing.files[index]
      let begun = try await api.post("/v2/files", NewSharedFile(name: file.name, size: file.size, mime: file.mime), key: thing.key(file: index, "start"), as: BegunFile.self)
      thing = try changed(id, shelf: shelf) { $0.files[index].upload = begun.upload; $0.files[index].part = begun.part; $0.files[index].parts = begun.parts }
    }
    guard let upload = thing.files[index].upload, let part = thing.files[index].part, let parts = thing.files[index].parts, part > 0 else { throw SharedFault.unreadable }
    let path = folder.appendingPathComponent(thing.files[index].stored)
    while thing.files[index].etags.count < parts {
      try Task.checkCancellation()
      let sent = thing.files[index].etags.count
      let bytes = try piece(of: path, from: sent * part, most: min(part, thing.files[index].size - sent * part))
      let kept = try await api.put("/v2/files/\(upload)/parts/\(sent + 1)", bytes: bytes, key: thing.key(file: index, "p\(sent + 1)"), as: KeptPart.self)
      thing = try changed(id, shelf: shelf) { if $0.files[index].etags.count == sent { $0.files[index].etags.append(kept.etag) } }
    }
    let made = try await api.post("/v2/files/\(upload)/finish", AllParts(etags: thing.files[index].etags), key: thing.key(file: index, "finish"), as: MadeItem.self)
    _ = try changed(id, shelf: shelf) { $0.files[index].item = made.item.id }
  }

  /// `change`, for something that has to be there still.
  private static func changed(_ id: UUID, shelf: Shelf, _ make: (inout SharedThing) -> Void) throws -> SharedThing {
    guard let thing = change(id, shelf: shelf, make) else { throw SharedFault.unreadable }
    return thing
  }

  /// One part at a time: a share sheet has little memory.
  private static func piece(of path: URL, from start: Int, most: Int) throws -> Data {
    guard most > 0 else { return Data() }
    guard let file = try? FileHandle(forReadingFrom: path) else { throw SharedFault.unreadable }
    defer { try? file.close() }
    try file.seek(toOffset: UInt64(start))
    guard let bytes = try file.read(upToCount: most), bytes.count == most else { throw SharedFault.unreadable }
    return bytes
  }
}

// MARK: What's said and heard

struct NewSharedFile: Encodable {
  let name: String
  let size: Int
  let mime: String
  let space = "me"
}
struct BegunFile: Decodable {
  let upload: String
  let part: Int
  let parts: Int
}
struct KeptPart: Decodable { let etag: String }
struct AllParts: Encodable { let etags: [String] }
struct MadeItem: Decodable {
  struct Item: Decodable { let id: String }
  let item: Item
}
struct NewSharedTask: Encodable, Equatable {
  struct Details: Encodable, Equatable {
    let notes: String?
    let due: String?
  }
  let id: String
  let type = "task"
  let title: String
  let space = "me"
  let links: [String]
  let data: Details

  init(_ thing: SharedThing) {
    let words = [thing.text, thing.link].compactMap { $0 }.filter { $0 != thing.title }.joined(separator: "\n")
    id = thing.item
    title = Sharing.clipped(thing.title, 500)
    links = thing.files.compactMap(\.item)
    data = Details(notes: words.isEmpty ? nil : Sharing.clipped(words, Sharing.longestNotes), due: thing.due)
  }
}
