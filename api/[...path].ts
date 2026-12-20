// Funkcja Vercel: całe API pod /api/* obsługuje ten sam router co serwer lokalny.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleNode } from '../src/server/node-adapter';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleNode(req, res);
}
