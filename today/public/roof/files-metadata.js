// Pure, bounded app metadata. No URLs, body bytes or persistent state.
import { canonicalAppId } from "./router.js";
export const FILE_APPS = Object.freeze(["fitness", "weather", "markets", "chats", "mail", "calendar", "notes", "people", "hive"]);
export const FILE_LIMIT = 100;
export const driveId = value => typeof value === "string" && /^[A-Za-z0-9_-]{32}$/.test(value);
export const fileOperationId = () => crypto.randomUUID().replace(/-/g,"");
export const retryMessage = "That didn’t finish. Refresh to check before trying again.";
export const mediaPreview = type => /^(image\/(png|jpeg|gif|webp|avif)|audio\/(mpeg|mp4|ogg|wav|webm|aac|flac))$/.test(type);
export const textPreview = type => /^(text\/(plain|csv)|application\/json)$/.test(type);
const opaque = (v) => typeof v === "string" && /^[\w:-]{1,220}$/.test(v) ? v : null;
export const fileText = (v, max=255) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, max) : "";
const fold = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const fileQuery = (v) => fileText(v, 160);
export function normalizeWorkspaceFile(value, app) {
  if (!FILE_APPS.includes(app) || canonicalAppId(value?.app) !== app) return null;
  const id = opaque(value.id), objectId = opaque(value.objectId), intent = opaque(value.intent), name = fileText(value.name, 255);
  const mime = typeof value.mime === "string" && /^[\w.+-]+\/[\w.+-]+$/.test(value.mime) && value.mime.length <= 100 ? value.mime.toLowerCase() : "";
  if (!id || !objectId || !intent || !name || !mime) return null;
  const out = { id, app, name, mime, objectId, intent };
  if (["image", "audio", "document", "route", "workout"].includes(value.category)) out.category = value.category;
  for (const key of ["downloadIntent", "shareIntent"]) if (opaque(value[key])) out[key] = value[key];
  if (Number.isSafeInteger(value.size) && value.size >= 0) out.size = value.size;
  if (Number.isFinite(value.modifiedAt) && value.modifiedAt > 0) out.modifiedAt = value.modifiedAt;
  const source = fileText(value.source, 140);
  if (source) out.source = source;
  return out;
}
export const fileTypes = { all:"All types", folder:"Folders", pdf:"PDFs", documents:"Documents", images:"Images", audio:"Audio", video:"Videos", routes:"Routes", workouts:"Workouts", other:"Other files" };
export function fileType(item){
  const {kind,category,name}=item, mime=String(item.mime).toLowerCase();
  if(kind==="folder")return kind;
  if(category==="route"||/\.gpx$/i.test(name)||mime==="application/gpx+xml")return "routes";
  if(category==="workout"||/\.(fit|tcx|zwo|erg|mrc)$/i.test(name))return "workouts";
  if(category==="image"||mime.startsWith("image/")||/\.(jpe?g|heic|png|gif|webp|avif|svg)$/i.test(name))return "images";
  if(category==="audio"||mime.startsWith("audio/")||/\.(mp3|m4a|wav|ogg)$/i.test(name))return "audio";
  if(mime.startsWith("video/")||/\.(mp4|mov|webm)$/i.test(name))return "video";
  if(mime==="application/pdf"||/\.pdf$/i.test(name))return "pdf";
  return category==="document"||mime.startsWith("text/")||/\.(docx?|xlsx?|pptx?|pages|csv|md|txt|json|rtf|ics|odt)$/i.test(name)?"documents":"other";
}
export function filterWorkspaceFiles(files, { query = "", type = "all", source = "all", sort = "recent" } = {}) {
  const words = fold(fileQuery(query)).split(/\s+/).filter(Boolean);
  return files.filter((f) => (source === "all" || f.app === source) && (type === "all" || fileType(f) === type) && words.every((w) => fold(f.name + " " + (f.source || "")).includes(w)))
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "size" ? (b.size || 0) - (a.size || 0) : (b.modifiedAt || 0) - (a.modifiedAt || 0)) || a.name.localeCompare(b.name));
}
