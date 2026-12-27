// What a file is called as it's saved, whatever its name has in it.
export function attachmentDisposition(filename, mode = "attachment") {
  const name = String(filename || "Attachment").slice(0, 255).toWellFormed().replace(/[\x00-\x1f\x7f]/g, "_");
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/[!'()*]/g, ch => "%" + ch.charCodeAt(0).toString(16).toUpperCase());
  return `${mode}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
