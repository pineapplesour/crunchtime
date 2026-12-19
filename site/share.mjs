// Share a plan as a link: the deadlines are compressed into the part of the URL after "#",
// which browsers never send to a server. No syllabus text is included.
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }

export function slim(S) {
  return { v: 1, t: S.termStart || "", c: [S.cap.weekday, S.cap.weekend],
    k: S.courses.map((c) => [c.name, c.items.filter((i) => !i.removed).map((i) => [i.title, i.kind, i.due || "", i.weight ?? -1, i.hours ?? -1])]) };
}
export function unslim(o) {
  if (!o || o.v !== 1 || !Array.isArray(o.k)) throw new Error("bad share");
  let seq = 1;
  const courses = o.k.slice(0, 20).map(([name, items]) => ({
    id: "c" + seq++, name: String(name).slice(0, 80), short: (/^([A-Z]{2,5} \d{3,4}[A-Z]?)/.exec(name) || [String(name).slice(0, 18)])[0], text: "", skipped: 0,
    items: items.slice(0, 200).map(([title, kind, due, w, h]) => ({ id: "i" + seq++, title: String(title).slice(0, 120), kind: String(kind), due: /^\d{4}-\d\d-\d\d$/.test(due) ? due : null,
      weight: w >= 0 ? +w : null, hours: h >= 0 ? +h : null, line: "From a shared link", confidence: "high", flags: [], edited: true })),
  }));
  return { courses, termStart: /^\d{4}-\d\d-\d\d$/.test(o.t) ? o.t : "", from: "", cap: { weekday: +o.c[0] || 3, weekend: +o.c[1] || 0 }, mode: "plan", seq };
}
export async function encodeShare(S) {
  return b64u(await pipe(new TextEncoder().encode(JSON.stringify(slim(S))), new CompressionStream("deflate-raw")));
}
export async function decodeShare(s) {
  return unslim(JSON.parse(new TextDecoder().decode(await pipe(unb64u(s), new DecompressionStream("deflate-raw")))));
}
