// Keeps other websites out. Any page open in the browser can send requests to this computer, so without
// this one of them could approve a clip with the reviewer's login.

import type { IncomingHttpHeaders } from 'node:http';

export const HOST = '127.0.0.1';

/**
 * The Host check stops a website whose name was pointed at this computer. The Origin check stops all others:
 * a browser always says which page a POST comes from, and a page can't change that.
 */
export function isOurs(method: string | undefined, headers: IncomingHttpHeaders, port: number): boolean {
  if (headers.host !== `${HOST}:${port}`) return false;
  if (method === 'GET') return true;
  return method === 'POST' && headers.origin === `http://${HOST}:${port}` && headers['content-type'] === 'application/json';
}

/** Only our own files run, and only Mux gives video and pictures. No other site can put the page in a frame. */
export const safeHeaders = {
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "connect-src 'self'",
    'img-src https://image.mux.com',
    'media-src blob: https://stream.mux.com https://*.mux.com',
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};
