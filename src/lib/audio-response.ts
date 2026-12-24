/** Sends stored audio, with range support so the player can seek. */
export function audioResponse(req: Request, data: ArrayBuffer, type: string, cache: string) {
  const size = data.byteLength;
  const headers = { "content-type": type, "cache-control": cache, "accept-ranges": "bytes", "x-content-type-options": "nosniff" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!m || !(m[1] || m[2])) return new Response(data, { headers });
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  return new Response(data.slice(start, end + 1), { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}` } });
}
