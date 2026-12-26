# Strae

An iPhone travel app. You swipe through travel clips and like what you want to do, and an AI agent turns your likes into a day-by-day plan.

## Get the app on your phone

You need a Mac, an iPhone and a GitHub account that has been invited to this repo.

### 1. Accept the invite

Open the email from GitHub, or go to https://github.com/IsharDhaul/Strae/invitations.

### 2. Install the tools

- Node 24: download the macOS installer for version 24 from https://nodejs.org/en/download
- GitHub's command-line tool, `gh`: download the macOS installer from https://cli.github.com
- Git: open the Terminal app and run `xcode-select --install`. If it says the tools are already installed, carry on.

Close Terminal and open it again. `node -v` should print a number starting with `v24`.

### 3. Sign in to GitHub

```sh
gh auth login
```

Choose GitHub.com, then HTTPS, say yes to signing in Git, then choose "Login with a web browser".

This repo is public, and every commit shows its author's email. To keep yours private, open https://github.com/settings/emails, turn on "Keep my email addresses private", and copy the `noreply` address shown there. Then run:

```sh
git config --global user.name "Your Name"
git config --global user.email "the noreply address you copied"
```

### 4. Download the project

```sh
gh repo clone IsharDhaul/Strae
cd Strae
npm install
cp .env.example .env
```

The app still opens with `.env` empty, but the map needs the Mapbox token from step 5. Anything that talks to Supabase needs two lines filled in. In the Supabase dashboard, open the "strae" project and press "Connect" to find both:

- `EXPO_PUBLIC_SUPABASE_URL`: the project URL
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the publishable key, which starts with `sb_publishable_`. Never use a secret key here, because anything named `EXPO_PUBLIC_` ships inside the app

### 5. Get the accounts

**Expo** builds the app in the cloud, so you don't need Xcode. A personal Expo account can't invite people, so we share one Expo organization.

- Ishar, once: sign up at https://expo.dev/signup, open the account menu, choose "Create Organization", then invite Ishaan and Alex under the organization's settings, in Members.
- Ishaan and Alex: sign up at the same address and accept the invite.
- Everyone, in the project folder: `npx eas-cli@latest login`

**Mapbox** draws the maps. We share one account.

- Ishar, once: sign up at https://account.mapbox.com, copy the "Default public token", which starts with `pk.`, and put it in our password manager.
- Everyone: open `.env` and paste it after `EXPO_PUBLIC_MAPBOX_TOKEN=`. Never use a secret token, which starts with `sk.`. Anything named `EXPO_PUBLIC_` ships inside the app.

### 6. Put the app on your iPhone

We use our own development build, not Expo Go, because Expo Go can't run Mapbox. A development build is Strae with developer tools inside. You install it once, and it loads the latest code from your Mac.

**The cloud simulator build passed on 26 December 2026, so the app compiles with Mapbox.** No iPhone build has been made yet. Installing on an iPhone waits for Ishar's Apple Developer account.

**a. Connect the project to Expo (Ishar, once).**

```sh
npx eas-cli@latest init
```

Choose the organization. This adds the project's ID to `app.json`. Commit that change.

**b. Check that the app compiles (Ishar, optional).** This needs no Apple account. The result only runs in an iPhone simulator, so nobody installs it. It only shows whether the cloud can build the app.

```sh
npx eas-cli@latest build --platform ios --profile simulator
```

If it offers to open the build in a simulator, say no.

**c. Register each iPhone.** Apple only lets the app install on iPhones we have listed. Once the Apple account is active, Ishar runs:

```sh
npx eas-cli@latest device:create
```

Sign in with the Apple ID, choose "Website", and send the link to the others. On each iPhone, open the link in Safari, tap "Download Profile", then open Settings and tap Install. With a new Apple membership, Apple can take one to three days to accept a new iPhone.

**d. Build it (Ishar).** Do this after all three iPhones are registered. An iPhone added later needs a new build.

```sh
npx eas-cli@latest build --platform ios --profile development
```

Sign in to Apple when asked, let Expo create the certificate and profile, and select all three iPhones.

**e. Install it (everyone).** When the build finishes, Expo gives a link. Open it on your iPhone and tap Install.

**f. Turn on Developer Mode (everyone, once).** Tap the Strae icon and press OK on the alert. Then go to Settings > Privacy & Security > Developer Mode, turn it on and restart. After the restart, unlock the iPhone, tap "Turn On" and enter your passcode. The setting may not show until Strae is installed.

**g. Connect to your Mac (everyone, every time).** Put the iPhone and the Mac on the same Wi-Fi, then run this in the project folder:

```sh
npx expo start
```

Scan the QR code with the iPhone's camera and open it in Strae. If iOS asks to find devices on your local network, tap Allow.

**h. Check the map.** With Strae open and connected to your Mac, open Safari on the iPhone, type `strae://map-test` in the address bar and tap Open when it asks. You should see a dark globe. If the Mapbox token is missing, the screen says so. After changing `.env`, stop the server with Control and C and start it again.

**After someone adds a package with native code,** everyone needs a new build: repeat steps d and e. They will say so in [docs/now.md](docs/now.md).

## Make a change

A branch is your own working copy. A pull request shows what you changed and lets you merge it into `main`, the version we all share. You can ask Claude Code to do these steps for you.

```sh
git switch main                  # go to the shared version
git pull                         # download the latest changes
git switch -c ishar/swipe-feed   # make your branch: your name, a slash, a few words
```

Do your work and check it on your phone. Then:

```sh
npm run typecheck
npm run lint
git add .                        # choose everything you changed
git commit -m "Add swipe feed"   # save it with a short description
git push -u origin HEAD          # upload your branch
gh pr create --fill --web        # open the pull request page
```

Read through your own changes on that page. When the checks turn green, press "Squash and merge".

If someone else changed `package.json`, run `npm install` after `git pull`.

## Where things go

| Folder | What is in it | Who usually works there |
|---|---|---|
| `src/app/` | Screens | Ishar |
| `src/components/` | Reusable parts of screens | Ishar |
| `src/lib/` | Code that talks to Supabase | Shared |
| `assets/` | Images and fonts | Ishar |
| `supabase/` | Database changes and backend code | Shared |
| `pipeline/` | Getting clips in, tagging, taste scoring | Ishaan |
| `site/` | The website: policies and removal forms | Alex |
| `docs/` | Decisions, tasks and the Phase 0 checklist | Shared |

Anyone can edit anything. The names show who to ask first.

## Keep out of this repo

Anyone can read this repo, including its history, so deleting something later does not remove it.

- Keys and passwords. They go in `.env` on your Mac and in our password manager.
- Revenue plans, competitor notes and creator names.
- Personal contact details.

If a key is ever committed, replace it with a new one straight away. Deleting it from the file is not enough.

## Docs

- [Who is doing what now](docs/now.md)
- [Decisions](docs/decisions.md)
- [Phase 0 checklist](docs/phase-0.md)
- [Phase 1 plan](docs/phase-1.md): who builds what, and what each piece needs first
- [Product requirements (PRD)](docs/prd.md): what the app does. Update it whenever a decision changes a screen or how the app behaves
- [Design system](DESIGN.md): how it looks. The mock and screen PDFs are in our shared Drive
- [Private PRD](https://claude.ai/artifact/NT6t92TQS7Y8sjurBCCAZJ), which adds business and legal detail. Only the three of us can open it

## Copyright

Copyright 2026 the Strae team. All rights reserved. No license is granted. Expo's starter code is covered by [its own license](THIRD_PARTY_NOTICES.md).
