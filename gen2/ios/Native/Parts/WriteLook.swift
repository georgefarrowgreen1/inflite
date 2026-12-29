import SwiftUI
import UIKit

/// How each mark in what’s being written looks: its letters, how far in its line is, and the dot or the number before it.
enum WriteLook {
  static let step: CGFloat = 24
  static let main = UIColor { $0.userInterfaceStyle == .dark ? .white : UIColor(red: 0.063, green: 0.075, blue: 0.11, alpha: 1) }
  static let soft = UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.92, green: 0.93, blue: 1, alpha: 0.76) : UIColor(red: 0.086, green: 0.102, blue: 0.165, alpha: 0.72) }
  static let led = UIColor(Glow.words)

  static func font(_ mark: LineMark, _ marks: [NSAttributedString.Key: Any]) -> UIFont {
    func on(_ k: NSAttributedString.Key) -> Bool { (marks[k] as? Bool) == true }
    let style: UIFont.TextStyle = mark.k == "heading" ? .title2 : mark.k == "small" ? .headline : .body
    let base = UIFont.preferredFont(forTextStyle: style)
    if on(WriteSums.code) { return .monospacedSystemFont(ofSize: base.pointSize * 0.94, weight: on(WriteSums.bold) ? .bold : .regular) }
    var traits = base.fontDescriptor.symbolicTraits
    if on(WriteSums.bold) || mark.k == "heading" || mark.k == "small" { traits.insert(.traitBold) }
    if on(WriteSums.italic) { traits.insert(.traitItalic) }
    return base.fontDescriptor.withSymbolicTraits(traits).map { UIFont(descriptor: $0, size: 0) } ?? base
  }
  static func inset(_ mark: LineMark) -> CGFloat { mark.isList ? step * CGFloat(mark.deep + 1) : mark.k == "quote" ? 16 : 0 }

  /// All there is to say of how some words look, with the marks that make them so.
  static func dressed(_ marks: [NSAttributedString.Key: Any], _ mark: LineMark, number: Int) -> [NSAttributedString.Key: Any] {
    var out = marks.filter { WriteSums.kept.contains($0.key) || $0.key == .attachment }
    let way = NSMutableParagraphStyle()
    way.headIndent = inset(mark)
    way.firstLineHeadIndent = way.headIndent
    way.lineSpacing = 3
    way.paragraphSpacing = mark.isList ? 4 : 8
    out[WriteSums.line] = mark.words
    out[WriteSums.number] = number
    out[.paragraphStyle] = way
    out[.font] = font(mark, marks)
    out[.foregroundColor] = marks[WriteSums.href] != nil ? led : mark.k == "quote" ? soft : main
    if marks[WriteSums.href] != nil || (marks[WriteSums.under] as? Bool) == true { out[.underlineStyle] = NSUnderlineStyle.single.rawValue }
    if (marks[WriteSums.gone] as? Bool) == true { out[.strikethroughStyle] = NSUnderlineStyle.single.rawValue }
    return out
  }
  /// A dot, a ring or a square, by how far in it is, or its number.
  static func before(_ mark: LineMark, _ number: Int) -> String { mark.k == "number" ? "\(number)." : ["•", "◦", "▪︎"][min(mark.deep, 2)] }
  static func draw(_ mark: LineMark, _ number: Int, in line: CGRect, height: CGFloat) {
    if mark.k == "quote" {
      led.setFill()
      UIBezierPath(roundedRect: CGRect(x: line.minX, y: line.minY, width: 3, height: height), cornerRadius: 1.5).fill()
    } else if mark.isList {
      let font = font(LineMark(), [:])
      let words = NSAttributedString(string: before(mark, number), attributes: [.font: font, .foregroundColor: mark.k == "number" ? soft : led])
      let size = words.size()
      words.draw(at: CGPoint(x: line.minX + inset(mark) - size.width - 8, y: line.minY + max(0, (min(height, font.lineHeight + 3) - size.height) / 2)))
    }
  }
}

/// Puts the dot, the number or the bar before each line as its words are drawn, so none of them is ever something to write in.
final class WriteLayout: NSLayoutManager {
  override func drawBackground(forGlyphRange shown: NSRange, at origin: CGPoint) {
    super.drawBackground(forGlyphRange: shown, at: origin)
    guard let all = textStorage else { return }
    let words = all.string as NSString
    var at = words.lineRange(for: NSRange(location: characterRange(forGlyphRange: shown, actualGlyphRange: nil).location, length: 0)).location
    let end = NSMaxRange(characterRange(forGlyphRange: shown, actualGlyphRange: nil))
    while at < end, at < all.length {
      let whole = words.paragraphRange(for: NSRange(location: at, length: 0))
      let mark = LineMark(words: all.attribute(WriteSums.line, at: at, effectiveRange: nil) as? String)
      if mark.isList || mark.k == "quote" {
        let glyphs = glyphRange(forCharacterRange: whole, actualCharacterRange: nil)
        let first = lineFragmentRect(forGlyphAt: glyphs.location, effectiveRange: nil), used = lineFragmentUsedRect(forGlyphAt: glyphs.location, effectiveRange: nil)
        let last = lineFragmentUsedRect(forGlyphAt: max(glyphs.location, NSMaxRange(glyphs) - 1), effectiveRange: nil)
        let line = CGRect(x: first.minX, y: first.minY, width: first.width, height: used.height).offsetBy(dx: origin.x, dy: origin.y)
        WriteLook.draw(mark, all.attribute(WriteSums.number, at: at, effectiveRange: nil) as? Int ?? 1, in: line, height: mark.k == "quote" ? last.maxY - first.minY : used.height)
      }
      at = max(NSMaxRange(whole), at + 1)
    }
  }
}

/// A picture in what’s written, as wide as there’s room for; or a table or a rule, which only says that it’s there.
final class WriteThing: NSTextAttachment {
  let pic: String?
  let says: String?

  init(pic: String?, says: String?) {
    self.pic = pic
    self.says = says
    super.init(data: nil, ofType: nil)
    if pic == nil { image = says == nil ? Self.rule : Self.card(says!) }
  }
  required init?(coder: NSCoder) { return nil }

  override func attachmentBounds(for box: NSTextContainer?, proposedLineFragment line: CGRect, glyphPosition: CGPoint, characterIndex: Int) -> CGRect {
    guard let size = image?.size, size.width > 0, size.height > 0 else { return CGRect(x: 0, y: 0, width: line.width, height: 90) }
    let wide = min(line.width, max(size.width, pic == nil ? line.width : 0)), tall = size.height * wide / size.width
    // (no taller than most of a phone, whatever shape it is)
    return tall > 420 ? CGRect(x: 0, y: 0, width: wide * 420 / tall, height: 420) : CGRect(x: 0, y: 0, width: wide, height: tall)
  }

  private static let rule: UIImage = UIGraphicsImageRenderer(size: CGSize(width: 340, height: 17)).image { _ in
    UIColor.separator.setFill()
    UIBezierPath(rect: CGRect(x: 0, y: 8, width: 340, height: 1)).fill()
  }
  private static func card(_ words: String) -> UIImage {
    let size = CGSize(width: 340, height: 56)
    return UIGraphicsImageRenderer(size: size).image { _ in
      UIColor.gray.withAlphaComponent(0.16).setFill()
      UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: 14).fill()
      let way = NSMutableParagraphStyle()
      way.lineBreakMode = .byTruncatingTail
      (words as NSString).draw(in: CGRect(x: 14, y: 18, width: size.width - 28, height: 22), withAttributes: [.font: UIFont.systemFont(ofSize: 15), .foregroundColor: UIColor.gray, .paragraphStyle: way])
    }
  }
}
