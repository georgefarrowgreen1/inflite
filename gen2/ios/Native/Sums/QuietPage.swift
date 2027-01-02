import Foundation

/// What the web page is told of itself while it’s under something. `shut`: nothing of it can be read or reached, as something’s locked over it. `unread`: it’s only not for reading out, as the app’s own pages are
/// what’s there; the keyboard, and a passkey, still need somewhere in it to be. What’s on a page belongs to another process, which hiding the view it’s in doesn’t reach.
enum QuietPage {
  /// Put on what’s in the body and not on the body, where WebKit takes no notice of it. What comes later is told as it comes, and what was hidden already is left as it was.
  static func script(shut: Bool, unread: Bool) -> String {
    """
    (() => {
      const shut = \(shut), unread = \(unread), root = document.documentElement;
      for (const x of [root, ...document.querySelectorAll('dialog[open]')]) if (x) x.inert = shut;
      window.inflUnread?.disconnect(); window.inflUnread = undefined;
      const all = () => { for (const x of document.body?.children ?? []) {
        if (unread && !x.hasAttribute('aria-hidden')) { x.setAttribute('aria-hidden', 'true'); x.setAttribute('data-unread', ''); }
        if (!unread && x.hasAttribute('data-unread')) { x.removeAttribute('aria-hidden'); x.removeAttribute('data-unread'); }
      } };
      all();
      if (unread) {
        const sees = new MutationObserver(() => { if (document.body) sees.observe(document.body, { childList: true }); all(); });
        sees.observe(document, { childList: true }); if (root) sees.observe(root, { childList: true }); if (document.body) sees.observe(document.body, { childList: true });
        window.inflUnread = sees;
      }
    })(); 0
    """
  }
}
