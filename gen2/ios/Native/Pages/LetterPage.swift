import SwiftUI

/// An email and its answers: what it’s about, who each is from, its words straight on the page, what’s asked of their day as a card with a yes, and the ways to
/// answer at the foot, over it. One that’s read off the web’s own page, with a warning or files or its own layout, and one being written, are as any page is.
struct LetterPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  private var answers: [Act] {
    for part in paper.parts { if part.id == "answers", case .acts(let its) = part.what { return its.acts } }
    return []
  }
  /// The same in the look they all have from 14: one bar of glass, an answer first and then what’s mostly done with one.
  private var bar: [Act] {
    for part in paper.parts { if part.id == "bar", case .acts(let its) = part.what { return its.acts } }
    return []
  }
  private var isLetter: Bool { paper.parts.contains { $0.id.hasPrefix("from:") } }

  var body: some View {
    // (one that’s being written in answer is written as a new one is)
    if isLetter { letter } else if LetterWritten(paper.parts) != nil { WriteMailPage(paper) } else { PaperPage(paper) }
  }

  private var letter: some View {
    PageScroll(paper) {
      ForEach(paper.parts.filter { $0.id != "answers" && $0.id != "bar" }) { part in LetterPart(part: part) }
      if paper.hasMore { NewerLine() }
    }
    .safeAreaInset(edge: .bottom, spacing: 0) {
      if !bar.isEmpty { LetterBar(acts: bar).environment(\.paperLook, paper.look) } else if !answers.isEmpty { Answers(acts: answers).environment(\.paperLook, paper.look) }
    }
  }
}

private struct LetterPart: View {
  let part: Part

  var body: some View {
    switch part.what {
    case .list(let list) where part.id.hasPrefix("from:"):
      ForEach(list.rows) { row in FromLine(row: row) }
    case .say(let says) where part.id.hasPrefix("words:"):
      RunsText(part: says).lineSpacing(5).padding(.horizontal, 4).padding(.top, 8).padding(.bottom, 14).textSelection(.enabled)
    case .list(let list) where part.id == "plan":
      ForEach(list.rows) { row in Offer(row: row) }
    case .acts(let its) where part.id.hasPrefix("ideas:"): IdeaPills(acts: its.acts)
    default: PartView(part)
    }
  }
}

/// What could be done about it, after its last word: it scrolls with the letter, and isn’t another thing afloat over it.
private struct IdeaPills: View {
  let acts: [Act]

  var body: some View {
    LetterFlow(gap: 8) { ForEach(acts) { act in IdeaPill(act: act) } }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.vertical, 8)
  }
}

private struct IdeaPill: View {
  let act: Act
  @Environment(Native.self) private var native
  /// A day that’s in it, to be put in their calendar.
  private var adds: Bool { act.id.hasPrefix("add:") }

  var body: some View {
    Button { native.press(act) } label: {
      HStack(spacing: 8) {
        if adds { Glyph("calendar", size: 18).foregroundStyle(Glow.words).padding(.trailing, 4) }
        Text(act.label).font(.subheadline.weight(.semibold)).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        if let glyph = act.glyph { Glyph(glyph, size: 16).foregroundStyle(adds ? Ink.soft : Ink.main) }
      }
      .foregroundStyle(Ink.main)
      .padding(.horizontal, 16)
      .padding(.vertical, 8)
      .frame(minHeight: adds ? 52 : Look.tap)
      .background(Ink.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.96))
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
  }
}

/// Who it’s from, and the address it’s really from, always; with what can be done with this one of them behind its button.
private struct FromLine: View {
  let row: PaperRow
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    HStack(alignment: .top, spacing: 4) {
      if row.press == nil && row.href == nil { who.accessibilityElement(children: .combine) } else {
        Button { native.go(row.href, row.press) } label: { who.contentShape(Rectangle()) }.buttonStyle(Pressing(small: 0.985))
      }
      ForEach(row.acts ?? []) { act in
        if let acts = act.acts { ToolsMenu(act: act, acts: acts) } else { SmallAct(act: act) }
      }
    }
    .padding(.horizontal, 4)
    .padding(.top, 4)
  }

  private var who: some View {
    HStack(alignment: .top, spacing: RowView.gap) {
      if let face = row.face, !type.isAccessibilitySize { FaceView(face, size: 44) }
      VStack(alignment: .leading, spacing: 2) {
        ViewThatFits(in: .horizontal) {
          HStack(alignment: .firstTextBaseline, spacing: 8) {
            name
            Spacer(minLength: 4)
            time
          }
          VStack(alignment: .leading, spacing: 2) {
            name
            time
          }
        }
        if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, minHeight: Look.tap, alignment: .leading)
    }
  }
  private var name: some View { Text(row.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main) }
  @ViewBuilder private var time: some View { if let end = row.end { Text(end).font(.footnote).monospacedDigit().foregroundStyle(Ink.soft) } }
}

private struct ToolsMenu: View {
  let act: Act
  let acts: [Act]
  @State private var asks = false
  @State private var asked: Act?
  @Environment(Native.self) private var native

  var body: some View {
    Menu {
      ForEach(acts) { one in
        Button(role: one.kind == .danger ? .destructive : nil) {
          if one.sure == nil { native.press(one) } else {
            asked = one
            asks = true
          }
        } label: {
          if let glyph = one.glyph { Label(one.label, systemImage: Glyph.symbol(glyph)) } else { Text(one.label) }
        }
        .disabled(one.off == true)
      }
    } label: {
      Glyph(act.glyph ?? "more", size: 19).foregroundStyle(Ink.soft).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle())
    }
    .menuOrder(.fixed)
    .accessibilityLabel(act.label)
    .modifier(Asking(act: asked ?? act, asks: $asks))
  }
}

/// A plan that’s been seen in it: the day it’s for, what it is, and a yes. It arrives once, as if it had been lifted out of the words.
private struct Offer: View {
  let row: PaperRow
  @State private var isIn = false
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      HStack(spacing: RowView.gap) {
        if !type.isAccessibilitySize { tile }
        VStack(alignment: .leading, spacing: 2) {
          Text(row.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
          if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .accessibilityElement(children: .combine)
      if let acts = row.acts, !acts.isEmpty { ActsRow(acts: acts) }
    }
    .environment(\.onCard, true)
    .padding(Room.card)
    .card()
    .scaleEffect(isIn || still ? 1 : 0.94, anchor: .top)
    .opacity(isIn ? 1 : 0)
    .onAppear { withAnimation(still ? .easeOut(duration: 0.2) : .spring(response: 0.45, dampingFraction: 0.72).delay(0.12)) { isIn = true } }
  }

  /// “14 Jan”, as a leaf of a calendar; or its glyph, where no day’s known.
  @ViewBuilder private var tile: some View {
    let bits = (row.end ?? "").split(separator: " ")
    if bits.count == 2 {
      VStack(spacing: -1) {
        Text(String(bits[1])).font(.caption2.weight(.bold)).textCase(.uppercase)
        Text(String(bits[0])).font(.title3.weight(.bold)).monospacedDigit()
      }
      .foregroundStyle(Color.white)
      .frame(width: 50, height: 50)
      .background(LinearGradient(colors: [Glow.of(.event).0, Glow.of(.event).1], startPoint: .top, endPoint: .bottom), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
    } else if let glyph = row.glyph { GlyphTile(glyph) }
  }
}

/// One bar over the menu: the answer stands out, and the rest are beside it. With words too large for a line they’re under one another.
private struct LetterBar: View {
  let acts: [Act]

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 0) {
        ForEach(acts) { act in
          if act.id != acts.first?.id { Rectangle().fill(Ink.line).frame(width: 1, height: 22).accessibilityHidden(true) }
          LetterBarButton(act: act, isWide: false)
        }
      }
      VStack(spacing: 0) {
        ForEach(acts) { act in
          if act.id != acts.first?.id { Rectangle().fill(Ink.line).frame(height: 1).padding(.horizontal, 20).accessibilityHidden(true) }
          LetterBarButton(act: act, isWide: true)
        }
      }
    }
    .padding(4)
    .glass(29)
    .padding(.horizontal, Room.side)
    .padding(.vertical, 8)
  }
}

private struct LetterBarButton: View {
  let act: Act
  let isWide: Bool
  @State private var asks = false
  @Environment(Native.self) private var native

  var body: some View {
    Button { if act.sure != nil { asks = true } else { native.press(act) } } label: {
      words
    }
    .buttonStyle(Pressing(small: 0.95))
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .modifier(Asking(act: act, asks: $asks))
  }

  private var words: some View {
    HStack(spacing: 7) {
      if let glyph = act.glyph { Glyph(glyph, size: 18) }
      // (one under another there’s room for all of it, however large)
      Text(act.label).font(.subheadline.weight(.semibold)).lineLimit(isWide ? nil : 1).multilineTextAlignment(.leading)
    }
    .foregroundStyle(Ink.main)
    .padding(.horizontal, 12)
    .frame(maxWidth: .infinity, minHeight: 48)
    .fixedSize(horizontal: !isWide, vertical: isWide)
    .frame(maxWidth: .infinity)
    .contentShape(Capsule())
  }
}

/// The ways to answer, afloat over the end of it. They only begin an answer: nothing’s sent by one of these.
private struct Answers: View {
  let acts: [Act]

  var body: some View {
    ScrollView(.horizontal) {
      HStack(spacing: 8) { ForEach(acts) { act in AnswerButton(act: act) } }
        .padding(.horizontal, Room.side)
        .padding(.vertical, 8)
    }
    .scrollIndicators(.hidden)
    .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
  }
}

private struct AnswerButton: View {
  let act: Act
  @State private var asks = false
  @Environment(Native.self) private var native

  private var isGo: Bool { act.kind == .go }

  var body: some View {
    Button { if act.sure != nil { asks = true } else { native.press(act) } } label: {
      if isGo { words.background(Glow.go, in: Capsule()) } else { words.glass(24, live: true) }
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .modifier(Asking(act: act, asks: $asks))
  }

  private var words: some View {
    HStack(spacing: 7) {
      if let glyph = act.glyph { Glyph(glyph, size: 18) }
      Text(act.label).font(.body.weight(.semibold)).lineLimit(1)
    }
    .foregroundStyle(isGo ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
    .padding(.horizontal, 18)
    .frame(minHeight: 48)
    .contentShape(Capsule())
  }
}
