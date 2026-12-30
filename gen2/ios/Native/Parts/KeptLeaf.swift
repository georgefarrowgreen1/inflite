import SwiftUI

/// A file as a sheet of paper: its picture, which is looked at closely by pressing it, the words in it, or what it is and a way to open it.
struct KeptLeaf: View {
  let part: LeafBit
  @State private var looks = false
  @State private var isIn = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private static let ink = Glow.hex(0x33333c)
  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: 8, style: .continuous) }

  var body: some View {
    VStack(spacing: 14) {
      sheet
        .clipShape(shape)
        .shadow(color: Color(red: 0.12, green: 0.12, blue: 0.25).opacity(0.2), radius: 18, y: 10)
        .scaleEffect(isIn || still ? 1 : 0.96)
        .opacity(isIn ? 1 : 0)
      if part.words != nil || part.pic != nil { under }
    }
    .padding(.horizontal, 10)
    .onAppear { withAnimation(still ? .easeOut(duration: 0.2) : Animation.page) { isIn = true } }
    .fullScreenCover(isPresented: $looks) { if let pic = part.pic { PicView(key: pic, spoken: part.name) } }
  }

  @ViewBuilder private var sheet: some View {
    if let pic = part.pic { picture(pic) } else if let words = part.words { written(words) } else { plain }
  }

  @ViewBuilder private func picture(_ key: String) -> some View {
    if let image = native.picture(key) {
      Button { looks = true } label: {
        Image(uiImage: image).resizable().scaledToFit().frame(maxWidth: .infinity, maxHeight: 520).background(Color.white)
      }
      .buttonStyle(Pressing(small: 0.985))
      .accessibilityLabel(part.name)
      .accessibilityHint("Opens it to look at closely")
      .accessibilityAddTraits(.isImage)
    } else {
      Color.white.frame(height: 380).overlay { ProgressView().tint(Self.ink) }.accessibilityLabel("Opening")
    }
  }

  private func written(_ words: String) -> some View {
    Text(words)
      .font(.callout)
      .lineSpacing(3)
      .foregroundStyle(Self.ink)
      .textSelection(.enabled)
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, 28)
      .padding(.vertical, 32)
      .frame(maxWidth: .infinity, minHeight: 440, alignment: .topLeading)
      .background(Color.white)
  }

  /// What’s in it can’t be shown here, so nothing’s drawn that might look as if it were.
  private var plain: some View {
    VStack(spacing: 0) {
      Spacer(minLength: 24)
      GlyphTile(part.glyph, size: 52).padding(.bottom, 18)
      Text(part.name).font(.title2.weight(.bold)).tracking(-0.3).foregroundStyle(Self.ink)
      if !part.says.isEmpty { Text(part.says).font(.body).foregroundStyle(Self.ink.opacity(0.8)).padding(.top, 4) }
      if let note = part.note { Text(note).font(.subheadline).foregroundStyle(Self.ink.opacity(0.8)).padding(.top, 16) }
      if let open = part.open { opener(open).padding(.top, 24) }
      Spacer(minLength: 24)
    }
    .multilineTextAlignment(.center)
    .fixedSize(horizontal: false, vertical: true)
    .padding(.horizontal, 28)
    .frame(maxWidth: .infinity, minHeight: 440)
    .background(Color.white)
  }

  private func opener(_ act: Act) -> some View {
    Button { native.press(act) } label: {
      HStack(spacing: 8) {
        if let glyph = act.glyph { Glyph(glyph, size: 18) }
        Text(act.label).font(.body.weight(.semibold)).multilineTextAlignment(.center)
      }
      .foregroundStyle(Glow.onAccent)
      .padding(.horizontal, 26)
      .frame(minHeight: 50)
      .background(Glow.go, in: Capsule())
      .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
  }

  /// Under it, on glass: more of its words, and a way to open it.
  @ViewBuilder private var under: some View {
    let all = [part.more, part.open].compactMap { $0 }
    if !all.isEmpty { HStack(spacing: 10) { ForEach(all) { act in pill(act) } } }
  }
  private func pill(_ act: Act) -> some View {
    Button { native.press(act) } label: {
      Text(act.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main).multilineTextAlignment(.center).padding(.horizontal, 16).frame(minHeight: 44).glass(22, live: true)
    }
    .buttonStyle(Pressing())
  }
}
