export function sameOriginPost(request) {
  const site = request.headers.get("Sec-Fetch-Site");
  const origin = request.headers.get("Origin");
  if (site !== null && site !== "same-origin") return false;
  // A same-origin beacon can omit Origin or send null under no-referrer.
  if (origin === null || origin === "null") return site === "same-origin";
  return origin === new URL(request.url).origin;
}

// Direct browser reads can omit Origin. When supplied, both browser signals
// must agree before forwarding the current account's credentials.
export function sameOriginAPI(request, origin) {
  const read = request.method === 'GET' || request.method === 'HEAD';
  const site = request.headers.get('Sec-Fetch-Site');
  const source = request.headers.get('Origin');
  return (site === null || site === 'same-origin' || (read && site === 'none'))
    && (source === origin || (read && source === null));
}
