import CoreImage.CIFilterBuiltins
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// The ones of these that are in a page or a sheet (WholeBits). Those over the whole screen are PictureView and MapPage.
struct WholePartView: View {
  let part: WholeMore
  let id: String

  var body: some View {
    switch part {
    case .framed(let p): LetterFrame(id: id, part: p)
    case .secret(let p): SecretPartView(part: p)
    case .code(let p): QrPartView(part: p)
    case .crop(let p): CropView(id: id, part: p)
    case .view, .ground: EmptyView()
    }
  }
}

/// A key that’s shown this once. It’s never written down by the app, and LockShield is over it as they leave. What’s copied goes after ten minutes. (It’s shown only once, so it can still be pasted on a computer of theirs)
private struct SecretPartView: View {
  let part: SecretPart
  @State private var copied = 0
  private static let brief: TimeInterval = 10 * 60

  private func copy() {
    UIPasteboard.general.setItems([[UTType.utf8PlainText.identifier: part.value]], options: [.expirationDate: Date().addingTimeInterval(Self.brief)])
    copied += 1
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if !part.label.isEmpty { Text(part.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft) }
      Text(part.value)
        .font(.system(.title3, design: .monospaced).weight(.medium))
        .foregroundStyle(Ink.main)
        .lineSpacing(6)
        .fixedSize(horizontal: false, vertical: true)
        .privacySensitive()
        // (letter by letter, as it’s to be written down)
        .speechSpellsOutCharacters()
      Button(action: copy) {
        Label(copied == 0 ? "Copy" : "Copied for ten minutes", systemImage: copied == 0 ? "doc.on.doc" : "checkmark")
          .font(.body.weight(.semibold)).foregroundStyle(Ink.main).frame(maxWidth: .infinity, minHeight: 48).lens(24).contentShape(Capsule())
      }
      .buttonStyle(Pressing())
      .sensoryFeedback(.success, trigger: copied)
      if let text = part.text { Text(text).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(Room.card)
    .card()
  }
}

/// Dark on white whatever the phone’s look, with the edge it needs: some cameras read nothing else.
private struct QrPartView: View {
  let part: QrPart
  @State private var image: UIImage?

  var body: some View {
    ZStack {
      RoundedRectangle(cornerRadius: 26, style: .continuous).fill(Color.white)
      if let image { Image(uiImage: image).interpolation(.none).resizable().scaledToFit() }
    }
    .aspectRatio(1, contentMode: .fit)
    .frame(maxWidth: 260)
    .frame(maxWidth: .infinity)
    .accessibilityElement()
    .accessibilityLabel(part.label)
    .accessibilityAddTraits(.isImage)
    .task(id: part.value) { image = Self.drawn(part.value) }
  }
  private static func drawn(_ value: String) -> UIImage? {
    let its = CIFilter.qrCodeGenerator()
    its.message = Data(value.utf8)
    its.correctionLevel = "M"
    guard let code = its.outputImage else { return nil }
    // (four of its squares all round, and eight points to each)
    let wide = code.extent.insetBy(dx: -4, dy: -4), paper = CIImage(color: .white).cropped(to: wide)
    let all = code.composited(over: paper).transformed(by: CGAffineTransform(scaleX: 8, y: 8))
    return CIContext().createCGImage(all, from: all.extent).map { UIImage(cgImage: $0) }
  }
}

/// The part of their photo that shows in its round window: dragged, pinched, or turned. What’s kept is told as the finger’s lifted.
struct CropView: View {
  let id: String
  let part: CropPart
  @State private var crop = WholeSums.Crop()
  @State private var began: WholeSums.Crop?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let one = Wholes.shared.one(part.pic)
    VStack(spacing: 14) {
      if let image = one.image {
        GeometryReader { space in window(image, side: space.size.width) }
          .aspectRatio(1, contentMode: .fit)
          .frame(maxWidth: 360)
          .onAppear { tell(image) }
        Button {
          withAnimation(still ? nil : .spring(duration: 0.3, bounce: 0.1)) { change(crop.turned(), image) }
          tell(image)
        } label: {
          Label("Turn it", systemImage: "rotate.right").font(.body.weight(.semibold)).foregroundStyle(Ink.main).padding(.horizontal, 20).frame(minHeight: 46).lens(23).contentShape(Capsule())
        }
        .buttonStyle(Pressing())
      } else if one.isLost { WholeMissing(text: "That picture couldn’t be read here. Try a JPEG or a PNG.", again: again) } else { WholeWait(again: again) }
    }
    .frame(maxWidth: .infinity)
    .task(id: part.pic) { if Wholes.shared.look(part.pic) { again() } }
  }

  private func again() { native.press("\(id):again") }
  private func sides(_ image: UIImage) -> (wide: Double, high: Double) { (Double(image.size.width), Double(image.size.height)) }
  private func change(_ to: WholeSums.Crop, _ image: UIImage) {
    let size = sides(image)
    crop = to.within(wide: size.wide, high: size.high)
  }
  private func tell(_ image: UIImage) {
    let size = sides(image)
    native.press(id, value: crop.said(wide: size.wide, high: size.high))
  }

  private func window(_ image: UIImage, side: CGFloat) -> some View {
    let size = sides(image), flat = WholeSums.Crop.sides(wide: size.wide, high: size.high, turn: 0)
    return Image(uiImage: image)
      .resizable()
      .frame(width: side * CGFloat(flat.wide), height: side * CGFloat(flat.high))
      .rotationEffect(.degrees(Double(crop.turn) * 90))
      .scaleEffect(CGFloat(crop.near))
      .offset(x: side * CGFloat(crop.x), y: side * CGFloat(crop.y))
      .frame(width: side, height: side)
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .overlay { CropShade().fill(Color.black.opacity(0.45), style: FillStyle(eoFill: true)).clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous)).allowsHitTesting(false) }
      .overlay { Circle().strokeBorder(Color.white.opacity(0.9), lineWidth: 2).allowsHitTesting(false) }
      .contentShape(Rectangle())
      .highPriorityGesture(hand(image, side: side))
      .accessibilityElement()
      .accessibilityLabel(part.label)
      .accessibilityValue(String(format: "%.1f times as close", crop.near))
      .accessibilityAdjustableAction { way in
        change(crop.closer(crop.near * (way == .increment ? 1.25 : 0.8)), image)
        tell(image)
      }
      .accessibilityActions {
        Button("Move it up") { nudge(0, -0.1, image) }
        Button("Move it down") { nudge(0, 0.1, image) }
        Button("Move it left") { nudge(-0.1, 0, image) }
        Button("Move it right") { nudge(0.1, 0, image) }
      }
  }
  private func nudge(_ x: Double, _ y: Double, _ image: UIImage) {
    var to = crop
    to.x += x
    to.y += y
    change(to, image)
    tell(image)
  }
  private func hand(_ image: UIImage, side: CGFloat) -> some Gesture {
    DragGesture(minimumDistance: 1).simultaneously(with: MagnifyGesture(minimumScaleDelta: 0.01))
      .onChanged { now in
        let was = began ?? crop
        if began == nil { began = was }
        var to = was.closer(was.near * Double(now.second?.magnification ?? 1))
        to.x += Double((now.first?.translation.width ?? 0) / max(1, side))
        to.y += Double((now.first?.translation.height ?? 0) / max(1, side))
        change(to, image)
      }
      .onEnded { _ in
        began = nil
        tell(image)
      }
  }
}

/// All but what’s in the round.
private struct CropShade: Shape {
  func path(in rect: CGRect) -> Path {
    var all = Path(rect)
    all.addEllipse(in: rect)
    return all
  }
}
