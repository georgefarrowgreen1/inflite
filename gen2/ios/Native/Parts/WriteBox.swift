import SwiftUI
import UIKit

/// Somewhere to write that keeps its bold, its lists and its links. Every change is told to `changed`.
final class WriteText: UITextView, UITextViewDelegate {
  var changed: (([WroteLine]) -> Void)?
  /// The last line’s mark, when there’s nothing in it to hold one.
  private var last = LineMark()
  private let hint = UILabel()
  private let tail = UILabel()
  private var isSetting = false
  private var count = 1
  private lazy var bar = StyleBar(self)

  init() {
    let store = NSTextStorage(), layout = WriteLayout(), box = NSTextContainer(size: CGSize(width: 0, height: CGFloat.greatestFiniteMagnitude))
    box.widthTracksTextView = true
    box.lineFragmentPadding = 0
    layout.addTextContainer(box)
    store.addLayoutManager(layout)
    super.init(frame: .zero, textContainer: box)
    backgroundColor = .clear
    isScrollEnabled = false
    textContainerInset = UIEdgeInsets(top: 14, left: 0, bottom: 14, right: 0)
    adjustsFontForContentSizeCategory = false
    allowsEditingTextAttributes = false
    tintColor = WriteLook.led
    delegate = self
    for label in [hint, tail] {
      label.isUserInteractionEnabled = false
      label.isAccessibilityElement = false
      addSubview(label)
    }
    setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    registerForTraitChanges([UITraitPreferredContentSizeCategory.self]) { (me: WriteText, _: UITraitCollection) in me.dressAll() }
  }
  required init?(coder: NSCoder) { return nil }

  override var inputAccessoryView: UIView? {
    get { bar }
    set {}
  }
  var says: String? { didSet { showHint() } }

  // MARK: What it says

  var lines: [WroteLine] { WriteSums.lines(textStorage, last: last) }

  /// Puts these in place of all there is, with the cursor as near as it can be to where it was.
  func show(_ lines: [WroteLine], pictures: [String: UIImage]) {
    isSetting = true
    let at = selectedRange, all = WriteSums.text(lines)
    all.enumerateAttribute(WriteSums.thing, in: NSRange(location: 0, length: all.length)) { n, range, _ in
      guard n != nil else { return }
      all.addAttribute(.attachment, value: WriteThing(pic: all.attribute(WriteSums.pic, at: range.location, effectiveRange: nil) as? String, says: all.attribute(WriteSums.says, at: range.location, effectiveRange: nil) as? String), range: range)
    }
    last = lines.last.map { $0.k == "thing" ? LineMark() : LineMark($0.k, $0.deep ?? 0) } ?? LineMark()
    textStorage.setAttributedString(all)
    dressAll()
    see(pictures)
    selectedRange = NSRange(location: min(at.location, all.length), length: 0)
    // (what was undone and done again was to words that aren’t here now)
    undoManager?.removeAllActions(withTarget: textStorage)
    undoManager?.removeAllActions(withTarget: self)
    isSetting = false
    typeOn()
  }
  func see(_ pictures: [String: UIImage]) {
    textStorage.enumerateAttribute(.attachment, in: NSRange(location: 0, length: textStorage.length)) { one, range, _ in
      guard let one = one as? WriteThing, one.image == nil, let pic = one.pic, let image = pictures[pic] else { return }
      one.image = image
      layoutManager.invalidateLayout(forCharacterRange: range, actualCharacterRange: nil)
      layoutManager.invalidateDisplay(forCharacterRange: range)
      invalidateIntrinsicContentSize()
    }
  }

  /// The page has the pictures in it by now: only what each is changes, and not a letter round it.
  func know(_ lines: [WroteLine]) {
    let its = Dictionary(lines.compactMap { l in l.thing.flatMap { n in l.pic.map { (n, ($0, l.says)) } } }, uniquingKeysWith: { a, _ in a })
    guard !its.isEmpty else { return }
    var found: [(NSRange, String, String?)] = []
    textStorage.enumerateAttribute(WriteSums.thing, in: NSRange(location: 0, length: textStorage.length)) { n, range, _ in
      if let n = n as? Int, let (pic, says) = its[n], textStorage.attribute(WriteSums.pic, at: range.location, effectiveRange: nil) as? String != pic { found.append((range, pic, says)) }
    }
    for (range, pic, says) in found {
      textStorage.addAttributes([WriteSums.pic: pic, .attachment: WriteThing(pic: pic, says: says)], range: range)
      if let says { textStorage.addAttribute(WriteSums.says, value: says, range: range) }
    }
  }

  // MARK: Its lines

  private var words: NSString { textStorage.string as NSString }
  private func place(_ at: Int) -> NSRange {
    let whole = words.paragraphRange(for: NSRange(location: min(at, words.length), length: 0))
    let ends = whole.length > 0 && words.substring(with: NSRange(location: NSMaxRange(whole) - 1, length: 1)) == "\n"
    return ends ? NSRange(location: whole.location, length: whole.length - 1) : whole
  }
  private func mark(_ place: NSRange) -> LineMark { WriteSums.mark(textStorage, place, last: last) }
  private var here: LineMark { mark(place(selectedRange.location)) }
  /// Every line that any of what’s chosen is in.
  private var chosen: [NSRange] {
    let from = place(selectedRange.location), to = NSMaxRange(selectedRange)
    return WriteSums.places(words).filter { $0.location >= from.location && $0.location <= max(to, from.location) }
  }

  private func dressAll() {
    let places = WriteSums.places(words), marks = places.map { mark($0) }, numbers = WriteSums.numbers(marks)
    count = places.count
    textStorage.beginEditing()
    for (n, place) in places.enumerated() { dress(place, marks[n], numbers[n]) }
    textStorage.endEditing()
    typeOn()
  }
  private func dress(_ place: NSRange, _ mark: LineMark, _ number: Int) {
    if NSMaxRange(place) == textStorage.length { last = mark }
    let whole = NSRange(location: place.location, length: min(place.length + 1, textStorage.length - place.location))
    guard whole.length > 0 else { return }
    var all: [(NSRange, [NSAttributedString.Key: Any])] = []
    textStorage.enumerateAttributes(in: whole, options: []) { marks, range, _ in all.append((range, marks)) }
    for (range, marks) in all { textStorage.setAttributes(WriteLook.dressed(marks, mark, number: number), range: range) }
  }
  private func set(_ mark: LineMark, _ places: [NSRange]) {
    for place in places {
      let whole = NSRange(location: place.location, length: min(place.length + 1, textStorage.length - place.location))
      if whole.length > 0 { textStorage.addAttribute(WriteSums.line, value: mark.words, range: whole) }
      if place.location >= textStorage.length { last = mark }
    }
    dressAll()
    tell()
  }
  /// What’s typed next looks like what it’s after, and is in the line it’s in.
  private func typeOn(_ marks: [NSAttributedString.Key: Any]? = nil) {
    guard markedTextRange == nil else { return }
    let its = place(selectedRange.location), at = selectedRange.location
    var on = marks ?? (at > its.location ? textStorage.attributes(at: at - 1, effectiveRange: nil) : at < textStorage.length && its.length > 0 ? textStorage.attributes(at: at, effectiveRange: nil) : [:])
    for gone in [WriteSums.thing, WriteSums.pic, WriteSums.says, .attachment] { on[gone] = nil }
    // (a link stops at its end)
    if marks == nil, on[WriteSums.href] != nil, at >= NSMaxRange(its) || textStorage.attribute(WriteSums.href, at: at, effectiveRange: nil) == nil { on[WriteSums.href] = nil }
    let number = at < textStorage.length ? textStorage.attribute(WriteSums.number, at: its.location, effectiveRange: nil) as? Int ?? 1 : WriteSums.numbers(WriteSums.places(words).map { mark($0) }).last ?? 1
    typingAttributes = WriteLook.dressed(on, here, number: number)
    bar.show(self)
    showHint()
    setNeedsLayout()
  }

  private func tell() {
    guard !isSetting else { return }
    invalidateIntrinsicContentSize()
    changed?(lines)
  }

  // MARK: Typing

  func textView(_ view: UITextView, shouldChangeTextIn range: NSRange, replacementText typed: String) -> Bool {
    guard markedTextRange == nil else { return true }
    let its = place(range.location), mark = mark(its)
    if typed == "\n", range.length == 0 {
      // (Return on an empty line of a list leaves the list, and a heading is one line)
      if its.length == 0, mark != LineMark() {
        set(mark.isList && mark.deep > 0 ? LineMark(mark.k, mark.deep - 1) : LineMark(), [its])
        return false
      }
      if mark.k == "heading" || mark.k == "small", range.location == NSMaxRange(its) {
        swap(range, "\n")
        set(LineMark(), [place(selectedRange.location)])
        return false
      }
    } else if typed == " ", range.length == 0, mark == LineMark(), let begins = WriteSums.begins(words.substring(with: NSRange(location: its.location, length: range.location - its.location))), range.location == NSMaxRange(its) {
      swap(its, "")
      set(begins, [place(its.location)])
      return false
    }
    return true
  }
  func textViewDidChange(_ view: UITextView) {
    guard markedTextRange == nil, !isSetting else { return }
    // (the marks of what was typed over or joined on are put right: only in the line it’s in, while there are as many lines as there were)
    let its = place(selectedRange.location)
    if WriteSums.places(words).count != count { dressAll() } else {
      let number = its.location < textStorage.length ? textStorage.attribute(WriteSums.number, at: its.location, effectiveRange: nil) as? Int ?? 1 : 1
      textStorage.beginEditing()
      dress(its, mark(its), number)
      textStorage.endEditing()
    }
    tell()
    follow()
  }
  func textViewDidChangeSelection(_ view: UITextView) {
    guard !isSetting else { return }
    typeOn()
    if isFirstResponder { follow() }
  }
  func textViewDidBeginEditing(_ view: UITextView) { showHint() }
  func textViewDidEndEditing(_ view: UITextView) {
    showHint()
    // (what was being said, or made up of several keys, may have ended with nothing more typed)
    tell()
  }

  /// (by the way a keyboard does, so that shaking the phone can take it back)
  private func swap(_ range: NSRange, _ with: String) {
    guard let from = position(from: beginningOfDocument, offset: range.location), let to = position(from: from, offset: range.length), let where_ = textRange(from: from, to: to) else { return }
    isSetting = true
    replace(where_, withText: with)
    isSetting = false
  }
  override func deleteBackward() {
    let its = place(selectedRange.location), mark = mark(its)
    if selectedRange.length == 0, selectedRange.location == its.location, mark != LineMark(), markedTextRange == nil {
      set(mark.isList && mark.deep > 0 ? LineMark(mark.k, mark.deep - 1) : LineMark(), [its])
    } else { super.deleteBackward() }
  }
  override func paste(_ sender: Any?) {
    guard let words = UIPasteboard.general.string else { return }
    let one = words.trimmingCharacters(in: .whitespacesAndNewlines), low = one.lowercased()
    if low.hasPrefix("https://") || low.hasPrefix("http://"), let to = WriteSums.leads(one) { lead(to) } else { insertText(words.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "[\r\u{2029}]", with: "\n", options: .regularExpression)) }
  }

  /// Keeps the line that’s being written in sight, in whatever it’s scrolled in.
  private func follow() {
    DispatchQueue.main.async { [weak self] in
      guard let self, self.isFirstResponder, let end = self.selectedTextRange?.end else { return }
      var up = self.superview
      while let one = up, !(one is UIScrollView) { up = one.superview }
      let caret = self.caretRect(for: end)
      guard let page = up as? UIScrollView, caret.origin.y.isFinite, caret.height.isFinite else { return }
      page.scrollRectToVisible(self.convert(caret.insetBy(dx: 0, dy: -18), to: page), animated: false)
    }
  }

  // MARK: Its bar

  func isOn(_ form: NSAttributedString.Key) -> Bool {
    if selectedRange.length == 0 { return (typingAttributes[form] as? Bool) == true }
    var all = true
    textStorage.enumerateAttribute(form, in: selectedRange) { on, _, _ in if (on as? Bool) != true { all = false } }
    return all
  }
  var kind: LineMark { here }
  var link: String? { selectedRange.location < textStorage.length ? textStorage.attribute(WriteSums.href, at: selectedRange.location, effectiveRange: nil) as? String : nil }

  func form(_ form: NSAttributedString.Key) {
    let on = !isOn(form)
    if selectedRange.length == 0 {
      var marks = typingAttributes
      marks[form] = on ? true : nil
      typeOn(marks)
      return
    }
    if on { textStorage.addAttribute(form, value: true, range: selectedRange) } else { textStorage.removeAttribute(form, range: selectedRange) }
    dressAll()
    tell()
  }
  func line(_ k: String) {
    let now = here
    set(now.k == k ? LineMark() : LineMark(k, now.isList ? now.deep : 0), chosen)
  }
  override func toggleBoldface(_ sender: Any?) { form(WriteSums.bold) }
  override func toggleItalics(_ sender: Any?) { form(WriteSums.italic) }
  override func toggleUnderline(_ sender: Any?) { form(WriteSums.under) }

  /// What’s chosen leads there; with nothing chosen it’s the link the cursor’s in, or the address itself is put in. Nil: it leads nowhere any more.
  private func lead(_ to: String?) {
    var range = selectedRange
    if range.length == 0, link != nil {
      _ = textStorage.attribute(WriteSums.href, at: range.location, longestEffectiveRange: &range, in: place(range.location))
    }
    if range.length > 0 {
      if let to { textStorage.addAttribute(WriteSums.href, value: to, range: range) } else { textStorage.removeAttribute(WriteSums.href, range: range) }
    } else if let to {
      let shown = to.replacingOccurrences(of: "^(https?://|mailto:|tel:)", with: "", options: .regularExpression)
      swap(range, shown)
      textStorage.addAttribute(WriteSums.href, value: to, range: NSRange(location: range.location, length: (shown as NSString).length))
    }
    dressAll()
    tell()
  }
  func askLink() {
    var from = window?.rootViewController
    while let next = from?.presentedViewController { from = next }
    let was = link, at = selectedRange
    let ask = UIAlertController(title: was == nil ? "Where does it lead?" : "Change the link", message: nil, preferredStyle: .alert)
    ask.addTextField { field in
      field.text = was
      field.placeholder = "example.com"
      field.keyboardType = .URL
      field.autocapitalizationType = .none
      field.autocorrectionType = .no
      field.accessibilityLabel = "Link"
    }
    ask.addAction(UIAlertAction(title: "Cancel", style: .cancel) { [weak self] _ in _ = self?.becomeFirstResponder() })
    if was != nil {
      ask.addAction(UIAlertAction(title: "Take it out", style: .destructive) { [weak self] _ in
        self?.selectedRange = at
        self?.lead(nil)
        _ = self?.becomeFirstResponder()
      })
    }
    ask.addAction(UIAlertAction(title: was == nil ? "Add" : "Save", style: .default) { [weak self, weak ask] _ in
      self?.selectedRange = at
      if let to = WriteSums.leads(ask?.textFields?.first?.text ?? "") { self?.lead(to) }
      _ = self?.becomeFirstResponder()
    })
    from?.present(ask, animated: true)
  }

  // MARK: What’s drawn over it

  private func showHint() {
    hint.text = says
    hint.isHidden = textStorage.length > 0 || last != LineMark()
  }
  override func layoutSubviews() {
    super.layoutSubviews()
    hint.font = WriteLook.font(LineMark(), [:])
    hint.textColor = WriteLook.soft
    hint.frame = CGRect(x: 0, y: textContainerInset.top, width: bounds.width, height: hint.font.lineHeight + 2)
    // (an empty last line has nothing in it to draw its dot beside)
    let empty = place(textStorage.length).length == 0 && last.isList
    tail.isHidden = !empty
    if empty {
      let caret = caretRect(for: endOfDocument)
      tail.text = WriteLook.before(last, WriteSums.numbers(WriteSums.places(words).map { mark($0) }).last ?? 1)
      tail.font = hint.font
      tail.textColor = last.k == "number" ? WriteLook.soft : WriteLook.led
      tail.sizeToFit()
      if caret.origin.y.isFinite { tail.frame.origin = CGPoint(x: WriteLook.inset(last) - tail.bounds.width - 8, y: caret.midY - tail.bounds.height / 2) }
    }
  }
}

/// What’s written in one and the page’s own word of it, kept together: every change is told to the page, and what comes back is only put in the box where it’s news to it.
@MainActor final class WriteKeeps {
  private var echo = Echo()
  private var said: [WroteLine]?
  /// The page has this, or is about to.
  private var told = ""
  private var wait: Task<Void, Never>?

  /// (a long one isn’t told again at every letter, and is before anything else is pressed)
  func tell(_ lines: [WroteLine], id: String, native: Native, every pause: Int) {
    let key = WriteSums.key(lines), words = WriteSums.said(lines)
    guard key != told || wait != nil else { return }
    wait?.cancel()
    func send() {
      wait?.cancel()
      wait = nil
      native.unsent = nil
      told = key
      echo.sent(key)
      native.press(id, value: words)
    }
    if words.utf8.count < 6000 { return send() }
    native.unsent = send
    wait = Task { @MainActor in
      try? await Task.sleep(for: .milliseconds(pause))
      if !Task.isCancelled { send() }
    }
  }
  func hear(_ lines: [WroteLine], in box: WriteText, pictures: [String: UIImage]) {
    defer { box.see(pictures) }
    guard said != lines else { return }
    let key = WriteSums.key(lines), was = said.map { WriteSums.key($0) }
    said = lines
    if was == nil {
      box.show(lines, pictures: pictures)
      told = WriteSums.key(box.lines)
      return
    }
    // (only a picture’s come: what’s been typed since is newer than these words)
    guard key != was, wait == nil else { return box.know(lines) }
    let isNews = echo.came(key, over: WriteSums.key(box.lines)) != nil
    if echo.isStill { told = key }
    if isNews {
      box.show(lines, pictures: pictures)
      told = WriteSums.key(box.lines)
    } else { box.know(lines) }
  }
}

/// Over the keyboard while it’s written in: what sort of line, bold, italic, lists, a link, and the way to put the keyboard away.
private final class StyleBar: UIToolbar {
  private weak var box: WriteText?
  private var forms: [(UIBarButtonItem, NSAttributedString.Key)] = []
  private var lines: [(UIBarButtonItem, String)] = []
  private var link: UIBarButtonItem?

  init(_ box: WriteText) {
    self.box = box
    super.init(frame: CGRect(x: 0, y: 0, width: 390, height: 48))
    autoresizingMask = .flexibleWidth
    tintColor = WriteLook.main
    func item(_ symbol: String, _ label: String, _ does: @escaping (WriteText) -> Void) -> UIBarButtonItem {
      let one = UIBarButtonItem(image: UIImage(systemName: symbol), primaryAction: UIAction(title: label, image: UIImage(systemName: symbol)) { [weak box] _ in if let box { does(box) } })
      one.title = nil
      one.accessibilityLabel = label
      return one
    }
    let bold = item("bold", "Bold") { $0.form(WriteSums.bold) }, italic = item("italic", "Italic") { $0.form(WriteSums.italic) }
    let bullets = item("list.bullet", "Bulleted list") { $0.line("bullet") }, numbers = item("list.number", "Numbered list") { $0.line("number") }
    let link = item("link", "Link") { $0.askLink() }, done = item("keyboard.chevron.compact.down", "Done writing") { _ = $0.resignFirstResponder() }
    let style = UIBarButtonItem(image: UIImage(systemName: "textformat.size"), menu: UIMenu(children: [UIDeferredMenuElement.uncached { [weak box] give in
      let now = box?.kind.k
      give([("Heading", "heading"), ("Small heading", "small"), ("Text", "text"), ("Quote", "quote")].map { words, k in
        UIAction(title: words, state: now == k ? .on : .off) { [weak box] _ in if now != k { box?.line(k) } }
      })
    }]))
    style.accessibilityLabel = "Style"
    forms = [(bold, WriteSums.bold), (italic, WriteSums.italic)]
    lines = [(bullets, "bullet"), (numbers, "number")]
    self.link = link
    items = [style, bold, italic, bullets, numbers, link, .flexibleSpace(), done]
  }
  required init?(coder: NSCoder) { return nil }

  func show(_ box: WriteText) {
    for (one, form) in forms { one.isSelected = box.isOn(form) }
    for (one, k) in lines { one.isSelected = box.kind.k == k }
    link?.isSelected = box.link != nil
  }
}
