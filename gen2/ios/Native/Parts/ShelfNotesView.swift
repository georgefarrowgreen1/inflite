import SwiftUI

/// The newest note in its own words, and the ones before it. One that’s sealed and isn’t open here says so, over grey marks that are the same whatever’s in it.
struct ShelfNotesView: View {
  private let page: ShelfPiece<ShelfNotes>
  @Environment(Native.self) private var native

  init(_ page: ShelfPiece<ShelfNotes>) {
    self.page = page
  }

  private static let shut = "Only your devices can open this"

  var body: some View {
    ShelfLaid(page, hasRows: (page.got?.items.count ?? 0) > 1) {
      ShelfMarks()
    } inside: { got in
      if let first = got.items.first { ShelfNote(item: first, shut: Self.shut) }
      if let act = got.act { ShelfActs(acts: [act]).padding(.top, 26) }
      rows(Array(got.items.dropFirst())).padding(.top, got.act == nil ? 6 : 16)
    }
    .shelfDraws(.notes)
  }

  private func rows(_ items: [ShelfNotes.Item]) -> some View {
    VStack(spacing: 0) {
      ForEach(Array(items.enumerated()), id: \.element.id) { n, its in
        let text = its.shut == true ? Self.shut : its.words
        if n > 0 { ShelfRule() }
        ShelfRow(its.title, text: text, isSealed: its.sealed == true, says: Self.says(its, text), does: { native.open(its.href) }) { EmptyView() } end: { if let when = its.when { ShelfEnd(text: when) } }
          .grows(its.href, corner: 16)
      }
    }
  }

  private static func says(_ its: ShelfNotes.Item, _ text: String?) -> String {
    // (“Sealed note” says it already)
    [its.title, its.sealed == true && its.shut != true ? "sealed" : nil, text, its.when].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
  }
}

/// The newest, all of it pressed to open it: its name, and as much of what it says as goes on eight lines. The last two of those fade where there’s more.
private struct ShelfNote: View {
  let item: ShelfNotes.Item
  let shut: String
  @ScaledMetric(relativeTo: .title2) private var size: CGFloat = 22
  @ScaledMetric(relativeTo: .title2) private var between: CGFloat = 4
  /// How tall its words are, as far as they’re shown and all of them.
  @State private var seen: CGFloat = 0
  @State private var whole: CGFloat = 0
  @Environment(Native.self) private var native

  private var isShut: Bool { item.shut == true }
  private var isCut: Bool { whole > seen + 2 }

  var body: some View {
    Button { native.open(item.href) } label: {
      VStack(alignment: .leading, spacing: 0) {
        ShelfName(title: item.title, isSealed: item.sealed == true)
        if isShut {
          said("\(shut).").padding(.top, 10)
          ShelfMarks(side: 0).padding(.top, 20)
        } else if let words = item.words, !words.isEmpty {
          its(words).padding(.top, 10)
        } else if item.isNamed {
          ShelfMarks(side: 0).padding(.top, 20)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, FitsRoom.side)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.99))
    .grows(item.href, corner: 22)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityAddTraits(.isButton)
  }

  private func said(_ words: String) -> some View {
    Text(words).font(.system(size: size)).tracking(-0.4).lineSpacing(between).foregroundStyle(Ink.main).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
  }

  private func its(_ words: String) -> some View {
    said(words)
      .lineLimit(8)
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { seen = $0 }
      // (all of them, out of sight, to know whether there’s more)
      .background(alignment: .top) {
        said(words)
          .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { whole = $0 }
          .hidden()
          .accessibilityHidden(true)
      }
      .mask {
        if isCut {
          LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.733), .init(color: Color.black.opacity(0.16), location: 0.99)], startPoint: .top, endPoint: .bottom)
        } else { Rectangle() }
      }
  }

  private var says: String {
    let name = [item.title, item.sealed == true && !isShut ? "sealed" : nil, item.when].compactMap { $0 }.joined(separator: ", ")
    return [name, isShut ? shut : item.isNamed ? "What it says isn’t here yet" : item.words ?? ""].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ". ")
  }
}

/// A name as large as a page of its own would have it: a note’s, or a trip’s that has no figure.
struct ShelfName: View {
  let title: String
  var isSealed = false
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 36
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    HStack(spacing: 10) {
      Text(title)
        .font(.system(size: min(size, 60), weight: .bold))
        .tracking(-1.3)
        .foregroundStyle(Ink.main)
        .multilineTextAlignment(.leading)
        .lineLimit(type.isAccessibilitySize ? 5 : 3)
        .fixedSize(horizontal: false, vertical: true)
      if isSealed { Glyph("lock", size: 27).foregroundStyle(Ink.soft) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Six even rows of grey marks, which say nothing of what’s in a note: where there’s none, where it isn’t known yet, and where it’s sealed.
private struct ShelfMarks: View {
  var side: CGFloat = FitsRoom.side

  var body: some View {
    VStack(spacing: 13) {
      ForEach(0..<6, id: \.self) { line in
        HStack(spacing: 9) {
          ForEach(0..<5, id: \.self) { n in Capsule().fill(line == 5 && n > 1 ? Color.clear : FitsInk.ghost).frame(height: 11) }
        }
      }
    }
    .frame(maxWidth: 400)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, side)
  }
}
