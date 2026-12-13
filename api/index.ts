import type { IncomingMessage, ServerResponse } from 'http';

type RequestHandler = (req: IncomingMessage, res: ServerResponse) => unknown;

let cachedApp: RequestHandler | null = null;
let loadError: unknown = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (!cachedApp && !loadError) {
    try {
      const mod = await import('../server.js');
      const candidate =
        mod.app || (mod as unknown as { default?: RequestHandler }).default || null;
      if (typeof candidate !== 'function') {
        throw new Error('Express app export not found in server module.');
      }
      cachedApp = candidate;
    } catch (err) {
      loadError = err;
      console.error('Vercel API initialization error:', err);
    }
  }

  if (loadError || !cachedApp) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'API startup failed',
        detail: loadError instanceof Error ? loadError.message : String(loadError),
      }),
    );
    return;
  }

  return cachedApp(req, res);
}
