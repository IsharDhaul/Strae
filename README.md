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

No screen needs a key yet, so the app still opens with `.env` empty. Anything that talks to Supabase needs two lines filled in. In the Supabase dashboard, open the "strae" project and press "Connect" to find both:

- `EXPO_PUBLIC_SUPABASE_URL`: the project URL
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the publishable key, which starts with `sb_publishable_`. Never use a secret key here, because anything named `EXPO_PUBLIC_` ships inside the app

### 5. Run it

We use our own development build, not Expo Go, because the app needs Mapbox and Expo Go can't run it.

**In the iPhone simulator.** Install Xcode from the Mac App Store, open it once and let it finish installing. Then run:

```sh
npm run ios
```

You should see a screen that says "Strae". To stop the server, press Control and C in Terminal.

**On your iPhone.** This waits for the first development build, which is piece F4 in the [Phase 1 plan](docs/phase-1.md) and needs our Apple Developer account. The steps go here when that build exists.

**After someone adds a package with native code,** everyone needs a new build. They will say so in [docs/now.md](docs/now.md).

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
