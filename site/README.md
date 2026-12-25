# site

Strae's website: the upload terms, the copyright page and form, the intimate-image removal form, and the child safety page (B12 in the [Phase 1 plan](../docs/phase-1.md)). Plain web pages, with no framework. **Not published yet.** It waits for a domain.

What to do when a request arrives is in [docs/removal-requests.md](../docs/removal-requests.md).

- `pages/`: the words of each page
- `layout.html`, `static/`: what every page shares. The fonts are cut down to the letters the pages use
- `build.ts`: puts them together in `dist/`

```sh
cd site
npm install
npm run preview     # sample details. Then open dist/index.html
npm run build       # the real details, from .env in the main folder
npm run typecheck
npm test
```

Names, addresses and emails come from the `SITE_` lines in `.env`, because this repo is public. The published site does show them: the law asks for the copyright agent's details and our street address.

## The forms

Both forms send to the `removal-request` function in `supabase/functions/`, which saves to the `removal_requests` table. To put it on the real project, after the F2 tables are there:

```sh
npx supabase secrets set SITE_ORIGIN=https://our-domain
npx supabase functions deploy removal-request --no-verify-jwt
```

`--no-verify-jwt` lets people without an account send a form. Nothing limits how many requests one person can send yet.

If you change the upload terms, change the version date at the top of the page. The app records which version each person accepted.
