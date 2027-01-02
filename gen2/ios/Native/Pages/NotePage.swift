import SwiftUI

/// A note or a list, read off the web’s own page and written in here: its name large, its words with room, and each thing to tick as a line. One that’s
/// sealed, or only here to be read, comes as whatever parts it has.
struct NotePage: View {
  private let paper: Paper
  @State private var keeper = Keeper()
  @Environment(\.accessibilityReduceMotion) private var still

  /// (which line is which, kept without the page being drawn again for it)
  @MainActor private final class Keeper { var lines = LineKeys() }

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    let pieces = NoteSums.pieces(paper.parts)
    if pieces.contains(where: { if case .name = $0 { return true } else { return false } }) { written(laid(pieces)) } else { ThingPage(paper) }
  }

  private struct Laid: Identifiable {
    let id: String
    let piece: NoteSums.Piece
  }

  private func laid(_ pieces: [NoteSums.Piece]) -> [Laid] {
    keeper.lines.next(pieces.compactMap { if case .line(let line) = $0 { return line.words.value } else { return nil } })
    var n = -1
    return pieces.map { piece in
      switch piece {
      case .tools: return Laid(id: "tools", piece: piece)
      case .name: return Laid(id: "name", piece: piece)
      case .add: return Laid(id: "add", piece: piece)
      case .part(let part): return Laid(id: "part:\(part.id)", piece: piece)
      case .line:
        n += 1
        return Laid(id: "line:\(keeper.lines.keys[n])", piece: piece)
      }
    }
  }

  private func written(_ all: [Laid]) -> some View {
    PageScroll(paper, title: "") {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(all) { one in
          Group {
            switch one.piece {
            case .tools(let says, let acts): NoteTools(says: says, acts: acts)
            case .name(let id, let part): NoteField(part: part, id: id, kind: .name).font(.largeTitle.weight(.bold)).padding(.horizontal, NoteRoom.side).padding(.bottom, 10).accessibilityAddTraits(.isHeader)
            case .line(let line): NoteLine(line: line)
            case .add(let id, let part): NoteAdd(part: part, id: id)
            case .part(let part): NoteBit(part: part)
            }
          }
          .transition(.opacity)
        }
        if paper.hasMore { NewerLine().padding(.top, 14) }
      }
      .animation(still ? nil : Animation.small, value: all.map(\.id))
      .padding(.top, -14)
    }
  }
}

private enum NoteRoom {
  /// (from the page’s own edge: 24 altogether)
  static let side: CGFloat = 8
}

/// Whether it’s kept, and undo, redo and the rest: quiet, at the top.
private struct NoteTools: View {
  let says: String?
  let acts: [Act]

  var body: some View {
    HStack(spacing: 2) {
      if let says { Text(says).font(.footnote).foregroundStyle(Ink.soft).contentTransition(.opacity).frame(maxWidth: .infinity, alignment: .leading) } else { Spacer(minLength: 0) }
      ForEach(Array(acts.enumerated()), id: \.offset) { _, act in NoteTool(act: act) }
    }
    .padding(.leading, NoteRoom.side)
  }
}

private struct NoteTool: View {
  let act: Act
  @State private var asks = false
  @Environment(Native.self) private var native

  var body: some View {
    Button { if act.sure != nil { asks = true } else { native.press(act) } } label: {
      Glyph(act.glyph ?? "more", size: 20).foregroundStyle(Ink.main).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.3 : 1)
    .accessibilityLabel(act.label)
    .modifier(Asking(act: act, asks: $asks))
  }
}

/// The words themselves, straight on the page; and whatever else is there, as it is anywhere.
private struct NoteBit: View {
  let part: Part

  var body: some View {
    switch part.what {
    case .write: PartView(part).environment(\.inRows, true).padding(.horizontal, NoteRoom.side - Room.card)
    case .say: PartView(part).padding(.vertical, 6)
    default: PartView(part).padding(.vertical, 5)
    }
  }
}

/// One thing to tick: its circle, its words, and the way to take it out, a little fainter.
private struct NoteLine: View {
  let line: NoteSums.Line
  /// What’s just been pressed, shown until the page says so itself.
  @State private var mine: Bool?
  @Environment(Native.self) private var native

  private var isOn: Bool { mine ?? line.tick.on }

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 10) {
      TickButton(on: isOn, title: line.words.value.isEmpty ? "Nothing written yet" : line.words.value) {
        let next = !isOn
        mine = next
        native.press(line.tick.id, value: next ? "on" : "off")
      }
      .disabled(line.tick.off == true)
      .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + 6 }
      NoteField(part: line.words, id: line.id, kind: .line)
        .font(.body)
        .strikethrough(isOn, color: Color.secondary)
        .opacity(isOn ? 0.55 : 1)
        .padding(.vertical, 11)
      if let away {
        Button { native.press(away) } label: { Glyph("close", size: 14).foregroundStyle(Ink.soft).opacity(0.8).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle()) }
          .buttonStyle(Pressing())
          .accessibilityLabel(away.label)
          .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + 6 }
      }
    }
    .padding(.leading, NoteRoom.side)
    .frame(minHeight: 48)
    .onChange(of: line.tick) { _, _ in mine = nil }
    .task(id: mine) {
      // (if the page never says so, it wasn’t done, and it goes back to how it is)
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
  }

  /// (its handle is only the web page’s: that’s dragged, and pressing it does nothing)
  private var away: Act? { line.acts.first { $0.glyph == "close" } }
}

/// Where the next one’s written.
private struct NoteAdd: View {
  let part: InputPart
  let id: String

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 10) {
      Glyph("plus", size: 18).foregroundStyle(Ink.soft).frame(width: Room.lead)
      NoteField(part: part, id: id, kind: .add).font(.body).padding(.vertical, 11)
    }
    .padding(.leading, NoteRoom.side)
    .frame(minHeight: 48)
    .padding(.bottom, 8)
  }
}

/// Somewhere to write that’s the page itself, with no box round it. What’s typed goes to the page a letter at a time, as in any field.
private struct NoteField: View {
  /// What Return does, and what becomes of several lines at once.
  enum Kind { case name, line, add }
  let part: InputPart
  let id: String
  let kind: Kind
  @State private var typed = ""
  @State private var telling = Telling()
  @State private var began = false
  @FocusState private var isIn: Bool
  @Environment(Native.self) private var native
  @Environment(\.focusOn) private var focusOn
  @Environment(\.isOver) private var isOver

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      TextField(part.label, text: $typed, prompt: Text(part.holds ?? "").foregroundStyle(Ink.soft), axis: .vertical)
        .foregroundStyle(Ink.main)
        .tint(Glow.words)
        .focused($isIn)
        .onSubmit { enter(typed) }
        .accessibilityLabel(part.label)
      if let error = part.error { Text(error).font(.footnote).foregroundStyle(Look.bad) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .disabled(part.off == true)
    .onAppear {
      guard !began else { return }
      began = true
      telling.begins(part.value)
      typed = part.value
      if focusOn == id { isIn = true }
    }
    .onChange(of: focusOn) { _, now in if now == id { isIn = true } }
    .onChange(of: part.value) { _, now in if let says = telling.hears(now, over: typed) { typed = says } }
    .onChange(of: [id, part.value]) { was, now in
      // (it’s come to be known by something else since what’s here was told to it, as a page that was kept from before may be)
      guard began, was[0] != now[0], was[1] == now[1], typed != now[1] else { return }
      telling.begins(now[1])
      tell(typed)
    }
    .onChange(of: typed) { was, now in if began { change(was, now) } }
    .onChange(of: isIn) { _, now in if !now, isOver == (native.over != nil) { native.press("\(id):out") } }
  }

  private func change(_ was: String, _ now: String) {
    switch NoteSums.typed(now, over: was) {
    case .words(let words): tell(words)
    case .enter(let words): enter(words)
    case .many(_, let each) where kind == .name: tell(each.joined(separator: " "))
    case .many(let all, let each):
      // (the page makes a line of each)
      if telling.tells(all) { native.press(id, value: all) }
      typed = kind == .add ? "" : each[0]
      telling.expects(typed)
    }
  }
  private func tell(_ words: String) {
    let fits = part.most.map { Echo.cut(words, to: $0) } ?? words
    if typed != fits { typed = fits }
    if telling.tells(fits) { native.press(id, value: fits) }
  }
  private func enter(_ words: String) {
    // (all that’s written is there before it’s left)
    tell(words)
    native.press("\(id):enter")
    guard kind == .add, !typed.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
    typed = ""
    telling.expects("")
  }
}
