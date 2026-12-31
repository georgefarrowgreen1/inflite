import SwiftUI
import UIKit

/// Writing an email: the page is the letter. It’s always read off the web’s own, which keeps every word of it, and is set out here by what that calls each thing
/// (LetterSums.swift). One that isn’t known for a letter is laid out as any other page is.
struct WriteMailPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    if let its = LetterWritten(paper.parts) { LetterSheet(paper: paper, its: its) } else { PaperPage(paper) }
  }
}

private struct LetterSheet: View {
  let paper: Paper
  let its: LetterWritten
  @State private var began = false
  /// It goes up when the words are to be typed in.
  @State private var wants = 0
  @State private var isTyping = false
  @FocusState private var focus: String?
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ScrollView {
      letter
        .padding(.horizontal, Room.side)
        .padding(.top, 6)
        .padding(.bottom, 24)
        .frame(maxWidth: Room.widest)
        .frame(maxWidth: .infinity)
    }
    .scrollIndicators(.hidden)
    .scrollDismissesKeyboard(.interactively)
    .onScrollGeometryChange(for: Bool.self) { $0.contentOffset.y + $0.contentInsets.top < 6 } action: { _, now in if shows { stage.isAtTop = now } }
    .safeAreaInset(edge: .bottom, spacing: 0) { foot }
    .overlay(alignment: .top) { edge }
    .overlay(alignment: .topTrailing) { corner.padding(.trailing, Room.side).frame(height: PageTop.tall).offset(y: -PageTop.tall) }
    .background { Room.paper.ignoresSafeArea() }
    .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in isTyping = true }
    .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in isTyping = false }
    .animation(still ? .easeOut(duration: 0.15) : Animation.small, value: its.slip)
    .sensoryFeedback(.selection, trigger: its.slip?.title) { _, now in now != nil }
    .task(id: shows) { await begin() }
  }

  // MARK: The letter

  private var letter: some View {
    VStack(alignment: .leading, spacing: 14) {
      ForEach(Array(its.who.enumerated()), id: \.element.id) { n, one in LetterPeople(part: one.its, id: one.id, isFirst: n == 0, focus: $focus) }
      PartsLaid(parts: its.before)
      if let subject = its.subject { LetterSubject(part: subject.its, id: subject.id, focus: $focus) { wants += 1 } }
      words
      if let plan = its.plan { LetterPlan(plan: plan) }
      ForEach(its.files) { file in LetterFile(file: file) }
      PaperParts(paper: paper, parts: its.rest)
      // (pressed anywhere under it, the words are typed in)
      Color.clear.frame(height: 160).contentShape(Rectangle()).onTapGesture { wants += 1 }.accessibilityHidden(true)
    }
  }
  private var words: some View {
    let keys = Set(its.body.its.lines.compactMap(\.pic)), pictures = Dictionary(uniqueKeysWithValues: keys.compactMap { key in native.picture(key).map { (key, $0) } })
    return LetterBox(part: its.body.its, id: its.body.id, native: native, pictures: pictures, offers: its.slip?.title, wants: wants).padding(.top, -10)
  }

  // MARK: What’s round it

  /// The letter goes away under the clock and the corner’s buttons.
  private var edge: some View {
    LinearGradient(colors: [Room.paper, Room.paper.opacity(0)], startPoint: .top, endPoint: .bottom)
      .frame(height: 14)
      .overlay(alignment: .top) { Color.clear.frame(height: 0).background(Room.paper, ignoresSafeAreaEdges: .top) }
      .allowsHitTesting(false)
  }
  private var corner: some View {
    HStack(spacing: 10) {
      if let act = its.attach {
        Button { native.press(act) } label: { Glyph(act.glyph ?? "attach", size: 21).foregroundStyle(Ink.main).frame(width: 44, height: 44).glass(22, live: true) }
          .buttonStyle(Pressing())
          .disabled(act.off == true)
          .accessibilityLabel(act.label)
      }
      if let act = its.send { LetterSend(act: act) }
    }
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }
  @ViewBuilder private var foot: some View {
    VStack(spacing: 10) {
      if let slip = its.slip { LetterSlip(slip: slip).transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity)) }
      if its.slip == nil || !isTyping { dock }
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 8)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
  }
  private var dock: some View {
    HStack(spacing: 8) {
      ForEach(its.dock) { act in
        Button { native.press(act) } label: { Glyph(act.glyph ?? "more", size: 20).foregroundStyle(Ink.main).frame(width: 44, height: 44).glass(22, live: true) }
          .buttonStyle(Pressing())
          .disabled(act.off == true)
          .accessibilityLabel(act.label)
      }
      .dynamicTypeSize(...DynamicTypeSize.xxLarge)
      Spacer(minLength: 0)
      if let state = its.state { Text(state).font(.footnote).foregroundStyle(Ink.soft).multilineTextAlignment(.trailing).padding(.trailing, 6) }
    }
  }

  // MARK: Beginning

  /// A new one’s typed in at once, where there’s something still to say. One that’s been written is only opened.
  private func begin() async {
    guard shows, !began else { return }
    began = true
    try? await Task.sleep(for: .milliseconds(420))
    guard !Task.isCancelled else { began = false; return }
    let isBare = WriteSums.text(its.body.its.lines).string.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    guard isBare else { return }
    if let first = its.who.first, first.its.items.isEmpty { focus = first.id } else if let subject = its.subject, subject.its.value.isEmpty { focus = subject.id } else { wants += 1 }
  }
}

/// What it’s about, as the letter’s own heading. Return goes on to the words.
private struct LetterSubject: View {
  let part: InputPart
  let id: String
  let focus: FocusState<String?>.Binding
  let next: () -> Void
  @State private var typed = ""
  @State private var telling = Telling()
  @ScaledMetric(relativeTo: .title) private var size: CGFloat = 30
  @Environment(Native.self) private var native

  /// It’s one line of words, however many it takes to show, so a Return in it’s the end of it.
  private var one: Binding<String> {
    Binding(get: { typed }, set: { now in
      let its = NoteSums.typed(now, over: typed)
      switch its {
      case .words(let words), .enter(let words), .many(let words, _): typed = LetterSums.line(words, room: part.most ?? 500)
      }
      if case .enter = its {
        if telling.tells(typed) { native.press(id, value: typed) }
        native.press("\(id):enter")
        next()
      }
    })
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      TextField(part.label, text: one, prompt: Text(part.holds ?? part.label).foregroundStyle(Ink.soft), axis: .vertical)
        .font(.system(size: size, weight: .bold))
        .tracking(-0.6)
        .foregroundStyle(Ink.main)
        .tint(Glow.words)
        .submitLabel(.next)
        .focused(focus, equals: id)
        .frame(minHeight: 44)
        .accessibilityLabel(part.label)
        .disabled(part.off == true)
        .modifier(LetterKeeps(id: id, value: part.value, typed: $typed, telling: $telling))
      if let error = part.error { Text(error).font(.footnote.weight(.medium)).foregroundStyle(Look.bad) }
    }
  }
}

/// It’s only bright once it could go as it is.
private struct LetterSend: View {
  let act: Act
  @State private var asks = false
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows

  private var isReady: Bool { act.kind == .go }

  var body: some View {
    Button { if act.sure != nil { asks = true } else { native.press(act) } } label: {
      Group {
        if act.off == true { ProgressView().tint(Glow.onAccent) } else { Image(systemName: "arrow.up").font(.system(size: 20, weight: .bold)) }
      }
      .foregroundStyle(isReady ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.soft))
      .frame(width: 62, height: 44)
      .background(isReady ? AnyShapeStyle(Glow.go) : AnyShapeStyle(Ink.fill), in: Capsule())
      .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .keyboardShortcut(shows ? KeyboardShortcut(.return, modifiers: .command) : nil)
    .accessibilityLabel(act.label)
    .modifier(Asking(act: act, asks: $asks))
  }
}
