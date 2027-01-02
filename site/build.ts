// Turns pages/ and layout.html into a finished website in site/dist/. Names, addresses and emails
// are filled in from .env, because this repo is public and must not hold them.
//   npm run preview   sample details and a "Draft" line on every page
//   npm run build     the real details. Stops if one is missing
//   npm run home      only the home page, which needs no details. The policy pages are left out

import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const samples: Record<string, string> = {
  SITE_OPERATOR_NAME: '[Sample: legal name]',
  SITE_OPERATOR_ADDRESS: '[Sample: street address]',
  SITE_AGENT_NAME: '[Sample: copyright agent]',
  SITE_AGENT_ADDRESS: '[Sample: agent address]',
  SITE_AGENT_PHONE: '[Sample: agent phone]',
  SITE_AGENT_EMAIL: 'copyright@example.com',
  SITE_SAFETY_EMAIL: 'safety@example.com',
  SITE_REMOVAL_ENDPOINT: 'http://localhost:54321/functions/v1/removal-request',
};

const root = import.meta.dirname;
const dist = join(root, 'dist');
const isSample = process.argv.includes('--sample');
const homeOnly = process.argv.includes('--home');

const missing = Object.keys(samples).filter((name) => !process.env[name]);
if (!isSample && !homeOnly && missing.length > 0) {
  console.error(`Add these to .env first: ${missing.join(', ')}`);
  process.exit(1);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
cpSync(join(root, 'home'), dist, { recursive: true });
if (homeOnly) {
  for (const file of ['style.css', 'newsreader.woff2', 'newsreader-wordmark.woff2']) {
    cpSync(join(root, 'static', file), join(dist, file));
  }
  console.log(`Built ${dist} with the home page only.`);
  process.exit(0);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    if (!(name in values)) throw new Error(`Nothing to put in {{${name}}}`);
    return values[name];
  });
}

const details = Object.fromEntries(
  Object.entries(samples).map(([name, sample]) => [
    name,
    escapeHtml(isSample ? sample : (process.env[name] ?? '')),
  ]),
);
const endpoint = isSample ? samples.SITE_REMOVAL_ENDPOINT : process.env.SITE_REMOVAL_ENDPOINT!;
const layout = readFileSync(join(root, 'layout.html'), 'utf8');
const draft = '<p class="draft">Draft. The details in brackets are samples.</p>';

cpSync(join(root, 'static'), dist, { recursive: true });

for (const file of readdirSync(join(root, 'pages'))) {
  const body = fill(readFileSync(join(root, 'pages', file), 'utf8'), details);
  const title = body.match(/<h1>(.+?)<\/h1>/)?.[1];
  if (!title) throw new Error(`${file} has no <h1>`);
  const page = fill(layout, {
    title,
    body,
    draft: isSample ? draft : '',
    endpointOrigin: new URL(endpoint).origin,
  });
  writeFileSync(join(dist, file), page);
}
console.log(`Built ${dist}${isSample ? ' with sample details. Do not publish it.' : ''}`);
