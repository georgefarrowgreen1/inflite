import SwiftUI

/// What there is to read, where it’s a lot of it: privacy, terms, what InFlite is, and how it is. Each heading and what’s under it is a card of its own, deep enough over the lake to be read all the way down.
struct LongWords: View {
  let parts: [Part]
  let press: (Act) -> Void

  /// A heading, where there’s one, and the words under it; or something that isn’t words, by itself.
  private struct Piece: Identifiable {
    let id: String
    var words: [Part]
    var isCard: Bool
  }
  private var pieces: [Piece] {
    var out: [Piece] = []
    for part in parts {
      switch part.what {
      case .head: out.append(Piece(id: part.id, words: [part], isCard: true))
      case .say(let its) where its.quiet != true:
        if let last = out.last, last.isCard { out[out.count - 1].words.append(part) } else { out.append(Piece(id: part.id, words: [part], isCard: true)) }
      default: out.append(Piece(id: part.id, words: [part], isCard: false))
      }
    }
    return out
  }

  var body: some View {
    LazyVStack(alignment: .leading, spacing: 14) {
      ForEach(pieces) { piece in
        if piece.isCard {
          VStack(alignment: .leading, spacing: 10) { ForEach(piece.words, id: \.id) { LongWord(part: $0) } }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(18)
            .card(22)
        } else { WayParts(parts: piece.words, isWorking: false, press: press) { _, _ in } }
      }
    }
  }
}

private struct LongWord: View {
  let part: Part

  var body: some View {
    switch part.what {
    case .head(let its): Text(its.text).font(.title3.weight(.bold)).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader)
    case .say(let its):
      Text(its.dot.map { "\($0) \(its.text)" } ?? its.text).font(its.strong == true ? .body.weight(.semibold) : .body).lineSpacing(3).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true)
    default: EmptyView()
    }
  }
}
