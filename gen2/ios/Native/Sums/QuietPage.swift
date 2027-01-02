import Foundation

/// What the web page is told of itself while it’s under something. `shut`: nothing of it can be read or reached, as something’s locked over it. `unread`: it’s only not for reading out, as the app’s own pages are
/// what’s there; the keyboard, and a passkey, still need somewhere in it to be. What’s on a page belongs to another process, which hiding the view it’s in doesn’t reach.
enum QuietPage {
  /// Put on what’s in the body and not on the body, where WebKit takes no notice of it. Nor does it of one on a window that’s open over the page, so what’s in that is told for itself. What comes later is told
  /// as it comes, and what was hidden already is left as it was. (`data-unread` is how the page’s own reading of itself knows that these are ours: app/src/native/way-page.ts.)
  static func script(shut: Bool, unread: Bool) -> String {
    """
    (() => {
      const shut = \(shut), unread = \(unread), root = document.documentElement;
      for (const x of [root, ...document.querySelectorAll('dialog[open]')]) if (x) x.inert = shut;
      window.inflUnread?.disconnect(); window.inflUnread = undefined;
      const all = () => { for (const its of [document.body, ...document.querySelectorAll('dialog[open]')]) for (const x of its?.children ?? []) {
        if (!x.hasAttribute('aria-hidden')) { x.setAttribute('aria-hidden', 'true'); x.setAttribute('data-unread', ''); }
      } };
      if (!unread) for (const x of document.querySelectorAll('[data-unread]')) { x.removeAttribute('aria-hidden'); x.removeAttribute('data-unread'); }
      else {
        all();
        window.inflUnread = new MutationObserver(all);
        window.inflUnread.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
      }
    })(); 0
    """
  }
}
