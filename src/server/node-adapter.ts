// Adapter Node http ↔ router API. Używany przez serwer lokalny i funkcję Vercel (api/[...path].ts).
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handle } from './router';

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

const MAX_BODY = 1_500_000;

async function readBody(req: IncomingMessage & { body?: unknown }): Promise<unknown> {
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object') return req.body; // Vercel parsuje JSON sam
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { throw Object.assign(new Error('Niepoprawny JSON.'), { status: 400 }); } }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw Object.assign(new Error('Zbyt duże żądanie.'), { status: 413 });
    chunks.push(c as Buffer);
  }
  if (!chunks.length) return undefined;
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw Object.assign(new Error('Niepoprawny JSON.'), { status: 400 }); }
}

export async function handleNode(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const send = (status: number, body: unknown, cacheSec = 0) => {
    const data = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cacheSec > 0 ? `public, max-age=0, s-maxage=${cacheSec}, stale-while-revalidate=30` : 'no-store', ...SECURITY_HEADERS });
    res.end(data);
  };
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const method = (req.method ?? 'GET').toUpperCase();
    let body: unknown;
    if (method === 'POST' || method === 'PUT') body = await readBody(req as IncomingMessage & { body?: unknown });
    const out = await handle({ method, path: url.pathname, query: url.searchParams, body });
    send(out.status, out.body, out.cacheSec);
  } catch (e: any) {
    send(e?.status ?? 500, { error: { code: e?.status === 413 ? 'too_large' : e?.status === 400 ? 'bad_json' : 'internal', message: e?.status ? e.message : 'Błąd wewnętrzny serwera.' } });
  }
}
