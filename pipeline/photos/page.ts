import type { Choices } from './find.ts';

/** The page a person picks from. It is one file beside its pictures, and it runs no code. */
export function pageOf({ city, country, landmark, photos }: Choices): string {
  const title = safe(landmark ? `${landmark}, ${city}` : `${city}, ${country}`);
  const cards = photos.map(
    ({ file, credit, about, reason }, i) => `
    <figure>
      <h2>${i + 1}</h2>
      <a href="${safe(credit.url)}" target="_blank" rel="noreferrer"><img src="${safe(file)}" alt="${safe(about)}"></a>
      <figcaption>
        <p><strong>${safe(credit.text)}</strong></p>
        <p><a href="${safe(credit.url)}" target="_blank" rel="noreferrer">See it on Pixabay</a></p>
        <p>${safe(reason)}</p>
      </figcaption>
    </figure>`,
  );
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width">
<title>${title}</title>
<style>
  body { font: 16px/1.4 system-ui; margin: 32px; background: #111; color: #eee; }
  main { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; align-items: start; }
  figure { margin: 0; }
  img { width: 100%; border-radius: 12px; }
  a { color: inherit; }
</style>
<h1>${title}</h1>
<p>Pick one, or none. Check that it really is the place, and that nobody in it can be recognized.</p>
<main>${cards.join('')}
</main>
</html>
`;
}

/** Names and tags are written by strangers. */
function safe(text: string): string {
  return text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
}
