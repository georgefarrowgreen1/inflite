import SwiftUI

/// What they’ve said they like, a line each on its own piece of paper: pressed to change it, and its cross takes it away.
struct TrustLikesView: View {
  let part: TrustLikes
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      PartTitle(title: part.title)
      VStack(spacing: 8) {
        ForEach(part.rows) { row in
          TrustLine(row: row).transition(still ? .opacity : .asymmetric(insertion: .opacity.combined(with: .scale(scale: 0.96)), removal: .opacity.combined(with: .move(edge: .trailing))))
        }
      }
      .animation(still ? .easeOut(duration: 0.2) : Animation.page, value: part.rows.map(\.id))
      if let foot = part.foot { Text(foot).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 4) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct TrustLine: View {
  let row: TrustLikes.Line
  @State private var asks = false
  /// It’s been taken away here, and waits for the page to say so.
  @State private var isGoing = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var isSaid: Bool { row.none == nil }

  var body: some View {
    HStack(spacing: 0) {
      Button { if let press = row.press { native.press(press) } } label: { words }
        .buttonStyle(Pressing(small: 0.985))
        .disabled(row.press == nil)
        .accessibilityHint("Changes it")
      if let away = row.away { cross(away) }
    }
    .background(isSaid ? AnyShapeStyle(Room.paper) : AnyShapeStyle(Ink.fill), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    .opacity(isGoing ? 0.35 : row.off == true ? 0.6 : 1)
    .task(id: isGoing) {
      // (it couldn’t be, so it’s still theirs)
      guard isGoing else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { withAnimation(still ? nil : Animation.small) { isGoing = false } }
    }
  }

  private var words: some View {
    HStack(spacing: 10) {
      VStack(alignment: .leading, spacing: 2) {
        TrustText(words: row.words)
        if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if let none = row.none {
        if !none.isEmpty { Text(none).font(.subheadline).foregroundStyle(Ink.soft) }
        Glyph("plus", size: 17).foregroundStyle(Ink.soft)
      }
    }
    .padding(.leading, Room.card)
    .padding(.trailing, row.away == nil ? Room.card : 4)
    .padding(.vertical, 13)
    .frame(minHeight: 52)
    .contentShape(Rectangle())
  }

  private func cross(_ act: Act) -> some View {
    Button {
      if act.sure != nil { asks = true } else {
        withAnimation(still ? nil : Animation.small) { isGoing = true }
        native.press(act)
      }
    } label: {
      Glyph("close", size: 15).foregroundStyle(Ink.soft).frame(width: 48, height: 52).contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.85))
    .disabled(act.off == true || isGoing)
    .sensoryFeedback(.impact(weight: .light), trigger: isGoing) { _, now in now }
    .accessibilityLabel(act.label)
    .modifier(Asking(act: act, asks: $asks))
  }
}

/// Somewhere to say another. Who’ll be able to read it is said for as long as it’s being written.
struct TrustJotView: View {
  let part: TrustJot
  let id: String
  @State private var typed = ""
  @State private var sent = 0
  @FocusState private var isIn: Bool
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var words: String { typed.trimmingCharacters(in: .whitespacesAndNewlines) }
  private var isReady: Bool { !words.isEmpty && part.off != true }
  private var isOpen: Bool { isIn || !typed.isEmpty }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 6) {
        Button { isIn = true } label: { Glyph("plus", size: 20).foregroundStyle(Ink.soft).frame(width: 44, height: 56) }
          .buttonStyle(.plain)
          .accessibilityHidden(true)
        TextField(part.hint, text: $typed, prompt: Text(part.hint).foregroundStyle(Ink.soft), axis: .vertical)
          .lineLimit(1...4)
          .font(.body)
          .foregroundStyle(Ink.main)
          .tint(Glow.words)
          .focused($isIn)
          .padding(.vertical, 12)
          .accessibilityLabel(part.hint)
          .accessibilityHint(part.note)
        if isOpen { send.transition(.opacity) }
      }
      .padding(.leading, 6)
      .padding(.trailing, isOpen ? 6 : 18)
      .frame(minHeight: 56)
      .background(Ink.fill, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
      if isOpen {
        Text(part.note).font(.subheadline).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 6).transition(.opacity).accessibilityHidden(true)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .animation(still ? nil : Animation.small, value: isOpen)
    .sensoryFeedback(.impact(weight: .light), trigger: sent)
    .onAppear { if typed.isEmpty { typed = part.text ?? "" } }
    .onChange(of: part.text) { _, now in if let now, typed.isEmpty { typed = now } }
    .onChange(of: typed) { _, now in if now.count > part.most { typed = String(now.prefix(part.most)) } }
  }

  private var send: some View {
    Button {
      native.press(id, value: words)
      sent += 1
      typed = ""
      isIn = false
    } label: {
      Text(part.send)
        .font(.body.weight(.semibold))
        .foregroundStyle(isReady ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.soft))
        .fixedSize()
        .padding(.horizontal, 16)
        .frame(minHeight: 44)
        .background(isReady ? AnyShapeStyle(Glow.go) : AnyShapeStyle(Ink.fill), in: Capsule())
        .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(!isReady)
  }
}

/// What’s been suggested and not kept: who did, what saying yes does, and the two answers. Its words are pressed to be changed first.
struct TrustAskedView: View {
  let part: TrustAsked

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      PartTitle(title: part.title)
      ForEach(part.rows) { TrustAskedCard(row: $0) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct TrustAskedCard: View {
  let row: TrustAsked.One
  @Environment(Native.self) private var native

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
    VStack(alignment: .leading, spacing: 12) {
      Button { native.open(row.href) } label: { words }
        .buttonStyle(Pressing(small: 0.985))
        .accessibilityHint("Its words can be changed first")
      if let heed = row.heed { TrustHeed(text: heed) }
      Text(row.told).font(.subheadline).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true)
      TrustAnswers(acts: row.acts, isMain: true)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(Room.card)
    .background(Room.paper, in: shape)
    .overlay { shape.strokeBorder(Glow.hex(0xffab52), lineWidth: 1.5).allowsHitTesting(false) }
    .environment(\.onCard, true)
    .grows(row.href, corner: 22)
  }

  private var words: some View {
    HStack(spacing: 10) {
      VStack(alignment: .leading, spacing: 2) {
        TrustText(words: row.words)
        Text(row.says).font(.subheadline).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      Glyph("edit", size: 17).foregroundStyle(Ink.soft)
    }
    .frame(minHeight: 44)
    .contentShape(Rectangle())
  }
}
