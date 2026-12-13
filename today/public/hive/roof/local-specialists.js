// Suggestions always stay editable. Do not rewrite unfamiliar proper names,
// links, quoted facts or numbers based on a spelling guess.
export function spelling(text, dictionary) {
  const common = { dont:"don’t", didnt:"didn’t", doesnt:"doesn’t", havent:"haven’t", couldnt:"couldn’t",
    shouldnt:"shouldn’t", wouldnt:"wouldn’t", isnt:"isn’t", wasnt:"wasn’t", im:"I’m", ive:"I’ve", i:"I" };
  const changes = new Map();
  for (const match of text.matchAll(/\b(we|they|you|he|she|it|i) +(is|are|am)\b/gi)) {
    const subject = match[1].toLowerCase();
    const verb = subject === "i" ? "am" : ["we","they","you"].includes(subject) ? "are" : "is";
    if (verb !== match[2].toLowerCase()) changes.set(match[0], (subject === "i" ? "I" : match[1]) + " " + verb);
    if (changes.size >= 12) break;
  }
  for (const word of text.split(/\s+/)) {
    if (changes.size >= 12) break;
    const token = word.replace(/^[("“]+|[.,!?)"”]+$/g, "");
    if (!/^[a-zA-Z]{1,18}$/.test(token) || changes.has(token)) continue;
    const lower = token.toLowerCase();
    if (Object.hasOwn(common, lower) && token !== common[lower]) changes.set(token, common[lower]);
    else if (token === lower && !dictionary.correct(token)) {
      const candidates = dictionary.suggest(token).slice(0, 3);
      if (candidates.length) changes.set(token, candidates.join(" / "));
    }
  }
  return [...changes].map(([word, suggestion]) => word + " → " + suggestion).join("\n") || "No obvious spelling issues found.";
}

export function tone(text, analyse) {
  const score = analyse(text);
  if (!Number.isFinite(score)) throw Error("incomplete");
  return score >= 0.15 ? "Mostly positive" : score <= -0.15 ? "Mostly negative" : "Neutral or mixed";
}

const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);

// Rank source sentences against a question, or their common direction.
// Extract verbatim and restore source order instead of inventing transitions.
export async function passages(task, source, query, embed) {
  const lines = source.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  if (lines.length > 24 || lines.some(s => s.length > 720)) throw Error("long");
  if (task === "search" && (!query || query.length > 120)) throw Error("invalid");
  const vectors = [];
  for (const line of lines) vectors.push(await embed(line));
  const target = task === "search" ? await embed(query) :
    vectors[0].map((_, i) => vectors.reduce((n, v) => n + v[i], 0) / vectors.length);
  const ranked = lines.map((line, i) => ({ line, i, score: dot(vectors[i], target) }))
    .sort((a, b) => b.score - a.score);
  if (task === "search") {
    const threshold = Math.max(0.12, ranked[0].score * 0.78);
    return ranked.filter(r => r.score >= threshold).slice(0, 3).map(r => r.line).join("\n") || "No close matches found.";
  }
  const keep = ranked.slice(0, Math.min(3, Math.ceil(lines.length / 3)));
  // A correction or cancellation can be the least similar sentence.
  for (const row of ranked) if (/\b(?:no|not|never|instead|cancelled|canceled|changed|correction|now)\b|n['’]t\b/i.test(row.line) && !keep.includes(row)) keep.push(row);
  return keep.sort((a,b) => a.i - b.i).map(r => r.line).join("\n");
}

// Only return indices into the caller's known lines and category list. A
// message is never interpreted as a prompt, a command or a calendar date.
export async function reviewLines(task, source, embed) {
  const lines=source.split('\n');
  if (!['digest','topics'].includes(task) || lines.length>12 || lines.some(s=>!s || s.length>300)) throw Error('invalid');
  const vectors=[];
  for (const line of lines) vectors.push(await embed(line));
  if (task==='digest') {
    const target=await embed('Important deadline, request for help, unanswered question, decision, promise or cancelled meeting');
    return vectors.map((v,i)=>({i,score:dot(v,target)}))
      .sort((a,b)=>b.score-a.score).slice(0,3).map(row=>String.fromCharCode(65+row.i)).join('');
  }
  // Aligned with the visible Work, Travel, Money, Fitness, Personal groups.
  const anchors=[];
  for(const title of ['Office work, business report, project meeting or client','Travel, flights, tourism, hotels and holidays',
    'Bills, finance, taxes, insurance and banking','Exercise, cycling, running and sports training',
    'Home, shopping, family, recipes or personal life']) anchors.push(await embed(title));
  return vectors.map(v=>{
    const scores=anchors.map((a,i)=>({i,score:dot(v,a)})).sort((a,b)=>b.score-a.score);
    const [best,next]=scores;
    return best.score>=0.25 && best.score-next.score>=0.04 ? String.fromCharCode(65+best.i) : 'F';
  }).join('');
}
