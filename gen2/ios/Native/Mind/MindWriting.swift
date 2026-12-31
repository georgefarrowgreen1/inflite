import SwiftUI
import UIKit

/// Something it’s written that they can put right where it stands. What’s changed is told as soon as they’re done with it, so what’s sent is always what’s seen.
private struct MindEdits<Read: View>: View {
  let id: String
  let text: String
  let font: Font
  let label: String
  @Binding var isOpen: Bool
  @ViewBuilder let read: (String) -> Read
  @State private var typed = ""
  /// What they’ve changed it to, until the page has it.
  @State private var mine: String?
  @FocusState private var isIn: Bool
  @Environment(Native.self) private var native

  private var talk: MindTalk { MindTalk.shared }
  /// There’s another place to write on this page, so which of them has the cursor is shown.
  private var hasLine: Bool { native.papers["/ask"]?.mind?.hasLine == true }

  var body: some View {
    Group {
      if isOpen {
        TextField(label, text: $typed, axis: .vertical)
          .font(font)
          .foregroundStyle(Ink.main)
          .tint(MindInks.sun)
          .focused($isIn)
          // (it’s here they’re writing, and not in the line)
          .padding(6)
          .background { RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.white.opacity(hasLine ? 0.08 : 0)) }
          .overlay { RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Color.white.opacity(hasLine ? 0.4 : 0), lineWidth: 1).allowsHitTesting(false) }
          .padding(-6)
          .onAppear {
            typed = mine ?? text
            Task { @MainActor in isIn = true }
          }
      } else { read(mine ?? text) }
    }
    .onChange(of: isIn) { was, now in
      // (the foot says “Done” for as long as the cursor’s here)
      if now { talk.note = id } else if talk.note == id { talk.note = nil }
      if was && !now { done() }
    }
    .onChange(of: talk.note) { was, now in if was == id, now == nil, isOpen { done() } }
    .onChange(of: isOpen) { was, now in if was && !now { done() } }
    .onChange(of: text) { _, _ in mine = nil }
    .onDisappear {
      if talk.note == id { talk.note = nil }
      if isOpen { done() }
    }
  }

  private func done() {
    let now = typed.trimmingCharacters(in: .whitespacesAndNewlines), had = mine ?? text
    if !now.isEmpty, now != had {
      mine = now
      native.press(id, value: now)
    }
    typed = now.isEmpty ? had : now
    if isOpen { isOpen = false }
  }
}

/// The pen, and what says they’re done.
private struct MindPen: View {
  let label: String
  @Binding var isOpen: Bool

  var body: some View {
    Button { isOpen.toggle() } label: {
      Image(systemName: isOpen ? "checkmark" : "pencil")
        .font(.system(size: 17, weight: .semibold))
        .foregroundStyle(isOpen ? AnyShapeStyle(MindInks.sun) : AnyShapeStyle(Ink.soft))
        .contentTransition(.symbolEffect(.replace))
        .frame(width: Look.tap, height: Look.tap)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .accessibilityLabel(isOpen ? "Done" : label)
  }
}

/// A note to somebody, as it’d be sent.
struct MindDraftView: View {
  let draft: MindDraft
  let id: String
  @State private var isOpen = false
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 18

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 10) {
        if let face = draft.face { FaceView(face, size: 28) } else { Image(systemName: Glyph.symbol(draft.via == .mail ? "mail" : "chat")).font(.system(.body, weight: .semibold)).foregroundStyle(Ink.soft).accessibilityHidden(true) }
        Text("To \(draft.to)").font(.system(.subheadline, weight: .semibold)).foregroundStyle(Ink.soft)
          .accessibilityLabel(draft.via == .mail ? "Email to \(draft.to)" : "Message to \(draft.to)")
        Spacer(minLength: 0)
        MindPen(label: "Change the words", isOpen: $isOpen).padding(.trailing, -10)
      }
      if let subject = draft.subject, !subject.isEmpty {
        Text(subject).font(.system(.headline, weight: .semibold)).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true).accessibilityLabel("Subject: \(subject)")
      }
      MindEdits(id: id, text: draft.text, font: .system(size: size), label: "Note to \(draft.to)", isOpen: $isOpen) { text in
        Text(text).font(.system(size: size)).lineSpacing(3).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .padding(.horizontal, 18)
    .padding(.top, 8)
    .padding(.bottom, 18)
    .mindBack(26)
    .padding(.horizontal, Room.side)
    .modifier(MindArrives(nth: 1))
  }
}

/// Something written for them: a poem, a note, a speech.
struct MindWroteView: View {
  let wrote: MindWrote
  let id: String
  let writing: Bool
  @State private var isOpen = false
  @State private var copied = 0
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 19

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(spacing: 0) {
        if let title = wrote.title { Text(title).font(.system(.title2, design: .serif, weight: .bold)).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader) }
        Spacer(minLength: 8)
        if !writing {
          copy
          MindPen(label: "Change the words", isOpen: $isOpen).padding(.trailing, -12)
        }
      }
      .frame(minHeight: Look.tap)
      MindEdits(id: id, text: wrote.text, font: .system(size: size, design: .serif), label: wrote.title ?? "What it wrote", isOpen: $isOpen) { text in
        MindWords(text: text, writing: writing, font: .system(size: size, design: .serif), line: 5, paragraph: 20).foregroundStyle(Ink.main).frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .padding(.horizontal, Room.side)
    .sensoryFeedback(.success, trigger: copied)
  }

  private var copy: some View {
    Button {
      UIPasteboard.general.string = [wrote.title, wrote.text].compactMap { $0 }.joined(separator: "\n\n")
      copied += 1
    } label: {
      Image(systemName: copied > 0 ? "checkmark" : "doc.on.doc").font(.system(size: 16, weight: .semibold)).foregroundStyle(Ink.soft).contentTransition(.symbolEffect(.replace)).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .accessibilityLabel(copied > 0 ? "Copied" : "Copy")
    .task(id: copied) {
      guard copied > 0 else { return }
      try? await Task.sleep(nanoseconds: 1_800_000_000)
      if !Task.isCancelled { copied = 0 }
    }
  }
}

/// Somewhere to type to Ask, with the camera and their photos at its start, and a way to talk at its end until there’s something to send.
struct MindBox: View {
  let field: String
  let hint: String
  /// It’s been opened to type in, and goes once it’s left with nothing in it.
  let isOpened: Bool
  @State private var typed = ""
  @State private var sent = 0
  @FocusState private var isIn: Bool
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 17

  private static let tall: CGFloat = 58
  private var sends: String? { Typed.sends(typed) }

  var body: some View {
    HStack(alignment: .bottom, spacing: 0) {
      if sends == nil {
        eye("camera.fill", "Take a picture of something", "eye:camera").padding(.leading, 6)
        eye("photo.on.rectangle", "Choose a picture", "eye:photos")
      } else { eyes.padding(.leading, 6) }
      TextField(hint, text: $typed, prompt: Text(hint).foregroundStyle(Ink.soft), axis: .vertical)
        .lineLimit(1...5)
        .font(.system(size: size))
        .foregroundStyle(Ink.main)
        .tint(MindInks.sun)
        .focused($isIn)
        .padding(.leading, 6)
        .padding(.vertical, 14)
        .frame(minHeight: Self.tall)
        .background { Color.clear.contentShape(Rectangle()).onTapGesture { isIn = true } }
      end
    }
    .glass(Self.tall / 2)
    .frame(maxWidth: Room.widest)
    .padding(.horizontal, Room.side)
    .padding(.bottom, 6)
    .animation(still ? nil : Animation.small, value: sends == nil)
    .sensoryFeedback(.impact(weight: .light), trigger: sent)
    .onAppear {
      typed = Drafts.shared[MindTalk.typed] ?? ""
      // (a moment, as what isn’t on the screen yet can’t be typed in)
      if isOpened { Task { @MainActor in isIn = true } }
    }
    .onChange(of: isOpened) { _, now in if now { isIn = true } }
    .onChange(of: typed) { _, now in Drafts.shared[MindTalk.typed] = now }
    .onChange(of: isIn) { was, now in
      // (it’s got ready while they type, as it is while they talk)
      if now, !was { MindTalk.shared.touched() }
      if was, !now, sends == nil { MindTalk.shared.types = false }
    }
  }

  /// Once there are words there’s less room, so the two are one: what’s typed is asked about the picture.
  private var eyes: some View {
    Menu {
      Button { look("eye:camera") } label: { Label("Take a picture of something", systemImage: "camera") }
      Button { look("eye:photos") } label: { Label("Choose a picture", systemImage: "photo.on.rectangle") }
    } label: {
      Image(systemName: "camera.fill").font(.system(size: 18, weight: .semibold)).foregroundStyle(Ink.main).frame(width: Look.tap, height: Self.tall).contentShape(Rectangle())
    }
    .accessibilityLabel("Ask it about a picture")
    .transition(.opacity)
  }

  private func look(_ id: String) {
    MindTalk.shared.shows = true
    native.press(id, value: typed)
  }

  private func eye(_ symbol: String, _ label: String, _ id: String) -> some View {
    Button { look(id) } label: {
      Image(systemName: symbol).font(.system(size: 18, weight: .semibold)).foregroundStyle(Ink.main).frame(width: Look.tap, height: Self.tall).contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .accessibilityLabel(label)
    .transition(.opacity)
  }

  @ViewBuilder private var end: some View {
    if sends != nil {
      Button(action: send) {
        Image(systemName: "arrow.up").font(.system(size: 19, weight: .bold)).foregroundStyle(Glow.onAccent).frame(width: 44, height: 44).background(Glow.go, in: Circle()).padding(7).contentShape(Rectangle())
      }
      .buttonStyle(Pressing(small: 0.9))
      .keyboardShortcut(isIn ? KeyboardShortcut(.return, modifiers: .command) : nil)
      .accessibilityLabel("Ask")
      .transition(.scale(scale: 0.6).combined(with: .opacity))
    } else if Hearing.can {
      Button {
        isIn = false
        MindTalk.shared.tap(on: "/ask")
      } label: {
        Image(systemName: "mic.fill").font(.system(size: 19, weight: .semibold)).foregroundStyle(Ink.main).frame(width: 46, height: Self.tall).padding(.trailing, 6).contentShape(Rectangle())
      }
      .buttonStyle(Pressing(small: 0.9))
      .accessibilityLabel("Talk to Ask")
      .transition(.opacity)
    }
  }

  private func send() {
    guard let text = sends else { return }
    native.press(field, value: text)
    sent += 1
    typed = ""
    isIn = false
    MindTalk.shared.types = false
  }
}
