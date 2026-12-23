// What the other app handed over: words, one web link, pictures and files, up to ten. Files are copied straight from
// place to place and never read into memory, as a share sheet has little of it.
import Foundation
import UniformTypeIdentifiers

struct ShareDraft {
  /// Where its files are until it's kept.
  let folder: URL
  var text: String?
  var link: String?
  var files: [SharedFile] = []
  /// The other app's own name for it.
  var named: String?
  /// How many things couldn't be read, or were one too many.
  var missed = 0
  /// What it is, when it’s from a watch or a bike computer and nothing else came with it.
  var training: Training?
  var isEmpty: Bool { text == nil && link == nil && files.isEmpty }

  /// What it's called until someone says otherwise.
  var title: String {
    if let named { return Sharing.clipped(named, 200) }
    if let line = text?.split(whereSeparator: \.isNewline).first(where: { !$0.allSatisfy(\.isWhitespace) }) { return Sharing.clipped(line.trimmingCharacters(in: .whitespaces), 80) }
    if let link { return URL(string: link)?.host ?? link }
    if files.count == 1 { return files[0].name }
    return files.allSatisfy { $0.mime.hasPrefix("image/") } ? "\(files.count) pictures" : "\(files.count) files"
  }
}

enum ShareRead {
  static func read(_ items: [NSExtensionItem], shelf: Shelf) async -> ShareDraft? {
    guard let folder = Sharing.draft(shelf: shelf) else { return nil }
    var draft = ShareDraft(folder: folder), all: [String] = []
    let given = items.flatMap { $0.attachments ?? [] }
    draft.missed = max(0, given.count - Sharing.most)
    for one in given.prefix(Sharing.most) {
      if let type = fileType(of: one) {
        if let file = await copy(one, as: type, to: folder, named: "f\(draft.files.count)") { draft.files.append(file) } else { draft.missed += 1 }
      } else if one.canLoadObject(ofClass: URL.self) {
        guard let address = Sharing.web(await link(one)) else { draft.missed += 1; continue }
        if draft.link == nil { draft.link = address } else { all.append(address) }
      } else if one.canLoadObject(ofClass: String.self) {
        if let text = await words(one) { all.append(text) } else { draft.missed += 1 }
      } else {
        draft.missed += 1
      }
    }
    // (whatever the other app says beside someone’s ride isn’t part of it)
    let kinds = Set(draft.files.map { $0.size <= Training.most ? Training.of(folder.appendingPathComponent($0.stored)) : nil })
    if kinds.count == 1, let kind = kinds.first, let kind, draft.link == nil, all.isEmpty {
      draft.training = kind
      return draft
    }
    // The words beside a link are its name. Otherwise they're part of what's being shared.
    let beside = items.compactMap { $0.attributedTitle?.string ?? $0.attributedContentText?.string }.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.first { !$0.isEmpty }
    if let beside, all.isEmpty {
      if draft.link == nil || beside.utf16.count > 200 || beside.contains(where: \.isNewline) {
        all.append(beside)
      } else if beside != draft.link {
        draft.named = beside
      }
    }
    let text = all.joined(separator: "\n\n").trimmingCharacters(in: .whitespacesAndNewlines)
    // (some apps share a page as its address in words as well)
    draft.text = text.isEmpty || text == draft.link ? nil : text
    return draft
  }

  /// The kind to take it as, if it's a file. Words and addresses aren't, unless they came as a file.
  private static func fileType(of one: NSItemProvider) -> UTType? {
    let types = one.registeredTypeIdentifiers.compactMap { UTType($0) }
    let isWords = { (type: UTType) in [UTType.plainText, .html, .rtf].contains { type.conforms(to: $0) } }
    let whole = types.filter { $0.conforms(to: .data) && !$0.conforms(to: .url) }
    if types.contains(where: { $0.conforms(to: .fileURL) }) { return whole.first ?? .fileURL }
    if let seen = whole.first(where: { type in [UTType.image, .audiovisualContent, .pdf].contains { type.conforms(to: $0) } }) { return seen }
    // (words are often there twice, the second time in some app's own way of writing them)
    return types.contains { isWords($0) || $0.conforms(to: .url) } ? nil : whole.first
  }

  private static func copy(_ one: NSItemProvider, as type: UTType, to folder: URL, named stored: String) async -> SharedFile? {
    await withCheckedContinuation { (next: CheckedContinuation<SharedFile?, Never>) in
      if type == .fileURL {
        one.loadItem(forTypeIdentifier: type.identifier, options: nil) { item, _ in
          let url = (item as? URL) ?? (item as? Data).flatMap { URL(dataRepresentation: $0, relativeTo: nil) }
          next.resume(returning: url.flatMap { place($0, name: nil, type: nil, in: folder, as: stored) })
        }
      } else {
        let name = one.suggestedName
        // (what's given here is gone once this returns, so it's copied at once)
        _ = one.loadFileRepresentation(forTypeIdentifier: type.identifier) { url, _ in
          next.resume(returning: url.flatMap { place($0, name: name, type: type, in: folder, as: stored) })
        }
      }
    }
  }

  private static func place(_ url: URL, name: String?, type: UTType?, in folder: URL, as stored: String) -> SharedFile? {
    let open = url.startAccessingSecurityScopedResource(), to = folder.appendingPathComponent(stored)
    defer { if open { url.stopAccessingSecurityScopedResource() } }
    guard url.isFileURL, (try? url.resourceValues(forKeys: [.isRegularFileKey]))?.isRegularFile == true else { return nil }
    do {
      try FileManager.default.copyItem(at: url, to: to)
      try FileManager.default.setAttributes([.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication], ofItemAtPath: to.path)
    } catch {
      try? FileManager.default.removeItem(at: to)
      return nil
    }
    guard let size = (try? FileManager.default.attributesOfItem(atPath: to.path))?[.size] as? Int else { return nil }
    let kind = type ?? UTType(filenameExtension: url.pathExtension), was = url.lastPathComponent
    return SharedFile(name: Sharing.fileName(name ?? was, was: was), mime: kind?.preferredMIMEType ?? "application/octet-stream", size: size, stored: stored)
  }

  private static func link(_ one: NSItemProvider) async -> URL? {
    await withCheckedContinuation { (next: CheckedContinuation<URL?, Never>) in
      _ = one.loadObject(ofClass: URL.self) { url, _ in next.resume(returning: url) }
    }
  }

  private static func words(_ one: NSItemProvider) async -> String? {
    await withCheckedContinuation { (next: CheckedContinuation<String?, Never>) in
      _ = one.loadObject(ofClass: String.self) { text, _ in next.resume(returning: text) }
    }
  }
}
