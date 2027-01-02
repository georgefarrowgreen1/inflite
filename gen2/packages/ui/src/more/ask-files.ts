/** Asks this device for files with nothing drawn for it: only while something's being pressed, or a browser asks for none. Thought better of, nothing's called. */
export function askFiles(then: (files: File[]) => void, want: { accept?: string; /** taken now, with the camera */ camera?: boolean; one?: boolean } = {}): void {
  document.querySelector('input[data-asks]')?.remove(); const at = document.createElement('input'); at.type = 'file'; at.multiple = !want.one; if (want.accept) at.accept = want.accept; if (want.camera) at.setAttribute('capture', 'environment'); at.hidden = true; at.dataset.asks = '';
  // (it's on the page while it's asking: the iPhone app reads what's wanted off it there)
  at.oncancel = () => at.remove(); at.onchange = () => { const all = [...at.files ?? []]; at.remove(); if (all.length) then(all); }; document.body.appendChild(at); at.click();
}
