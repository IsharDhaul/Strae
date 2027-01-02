# supabase

- `migrations/`: database changes. One change per pull request. Never edit a merged one; add a new one.
- `functions/`: backend code, including the trip agent. Secret keys are used here, never in `src/`.
- `seed.sql`: sample people and trips for a private copy. Never load it into the real project.
- `tests/`: the two-strangers test, and the promises the database keeps by itself.

[docs/tables.md](../docs/tables.md) lists every table in plain words.

## A private copy on your Mac

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) open. Docker runs the database in a sealed box, so nothing touches the real one.

```sh
npm run db -- start       # the first time downloads a lot. It prints a link to the dashboard, called Studio
npm run db -- db reset    # rebuild it from the migrations and the sample data
npm run db -- test db     # run the tests
npm run db:types          # after changing a table
npm run db -- stop
```

Sign in as a sample person with `me@example.com` and `sample-password`. The others are at the top of `seed.sql`.

In the app there are no passwords. Point `.env` at the private copy, using the address and the publishable key that `npm run db -- start` prints, and restart the dev server. Then sign in with a sample person's email or a new one. No email is really sent: the six-digit code shows up in the test inbox, whose link is printed too. This works in the simulator. A real iPhone can't reach your Mac at `127.0.0.1`, so use the Mac's own network address there.

`templates/code.html` is the email with the code. The real project has its own copy, under Authentication, Emails in the dashboard, in three templates: Confirm sign up, Magic link or OTP, and Change email address. If you change the file, change those too. The real project sends its emails through our own Resend account, set up under SMTP Settings in the same place.

## Adding a table

A new table starts closed: the app can't read or change it. In the same migration, turn on row-level security, then add a `grant` and a policy for exactly what the app needs. A new function starts open to everyone, so write `revoke execute on function ... from public, anon` under it.

On the real project a new table is closed to our own server code too, but a private copy opens it. So also grant `service_role` what the server needs, or it will work on your Mac and fail on the real one.

## The real project

Every migration up to `20270102020000` is in it. After adding one there, check that its recorded version matches the number in the file name. If a tool recorded the time it ran instead, the next push would run the same file again.

## Switching on clips

Steps 1 to 4 are done, and were tested with a short sent from a Mac. Step 5 is done for one reviewer, and nobody may post yet. In this order:

1. **Migrations: done.** They were `20261230000000_uploads.sql`, `20261231000000_delete_uploads.sql`, `20261231010000_review_clips.sql` and `20261231020000_shown_words.sql`. The review one stops the app from reading `clips.reviewed_by`, so a phone with code from before pull request 112 fails on the count of clips under Your data. Pulling `main` fixes it.
2. **Secrets: done.** In Supabase, under Edge Functions, Secrets, add `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_SIGNING_KEY` and `MUX_PRIVATE_KEY`. All have to come from the same Mux environment. None of them goes in this repo or in a chat.
3. **Functions: done.** `npm run db -- functions deploy video-webhook create-upload play-clip delete-upload review-clip`. Name them, or it deploys every function we have. Never add `--no-verify-jwt`: `config.jsonc` takes the login check off `video-webhook` alone. Afterwards, check in the dashboard that the other four still verify it.
4. **The webhook: done.** In Mux, in that same environment, add a webhook to `https://<project>.supabase.co/functions/v1/video-webhook`. Put the signing secret Mux then shows in Supabase as `MUX_WEBHOOK_SECRET`. It is not the one `mux webhooks listen` prints. Until it is there, `video-webhook` answers with an error.
5. **Who may post.** In the `config` table, add a row with the key `uploader_ids` and a list of user IDs as its value: `["<user ID>"]`. Until it is there, nobody can post. The people who review clips go in a second row, `reviewer_ids`, in the same way. They have to be 18 or older.
6. **First test of posting.** This waits for phone codes, because posting needs a confirmed phone number. On a real iPhone, post a clip from an account on the list. Its row in `clips` should go to `in-review` within a minute or two. The test screen shows only live clips, so approve it first, which needs the real upload terms (B12). Then open `strae://clip-test?id=<clip ID>` in a development build and watch it. Then, with `.env` pointing at the real project, run `npm run clean -- --real` in `pipeline/`. It only lists, and shouldn't list that clip.

## Switching on the review page

Done for Ishaan, and its first test passed. Each new reviewer needs steps 3 to 5. The page itself is never deployed: each reviewer runs it on their own Mac.

1. **Check the database.** `20261231020000_shown_words.sql` has to be in it, or `npm run send` fails and the page can't show a short's words.
2. **Check the function.** `review-clip` has to be deployed, with its login check on.
3. **Say who reviews.** Each reviewer signs up in the app with an email. Then their user ID goes in `config` under `reviewer_ids`. They have to be 18 or older.
4. **Point `.env` at the real project.** The page needs only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, so someone who only reviews needs no secret key.
5. **Open it.** In `pipeline/`, run `npm run review -- --real` and open the address it prints in Safari. It has to say REAL DATABASE at the top.
6. **First test.** Send one short with `npm run send -- <short-id> --real`. Check that the page shows its words, then approve it and watch it in the app. Send a second one, reject it, and check that the app doesn't find it.

To stop someone from reviewing, take their ID out of `reviewer_ids`. It works at once.

## Switching on account deletion

1. Done: `20270102000000_delete_accounts.sql` is in.
2. Deploy `delete-account`, and check in the dashboard that its login check is on. Never add `--no-verify-jwt`. It needs no secrets of its own.
3. Sign in with a test account, delete it, and check that its row is gone from `users` and from Authentication.

## Switching on booking links

Nothing shows until the last step, and no screen has the button yet (S19).

1. Done: `20270102020000_booking_links.sql` is in.
2. Deploy `booking-links`, and check in the dashboard that its login check is on. Never add `--no-verify-jwt`. It needs no secrets of its own.
3. Have checked matches in `finance.booking_options`. A match shows only once its `status` is `approved`.
4. In `config`, add `booking_links` with the value `true`. Setting it to `false` hides every link at once.
5. Tracked links come later, one partner at a time, in `booking_tracked_partners`. Only after everything in the table in PRD section 18 is done.

## Switching on phone sign-in

`functions/send-code/` texts the code, once our limits allow it. In this order:

1. In Twilio, upgrade the account. Make a Verify service, and turn on **Enable Custom Verification Code** in its General settings. In Verify's geographic permissions, allow the United States only.
2. In Supabase, under Authentication, Hooks, add a **Send SMS** hook that calls `send-code`, and make its secret. Leave the hook off for now.
3. In Supabase, under Edge Functions, Secrets, add `SEND_SMS_HOOK_SECRET`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_VERIFY_SERVICE_SID`. None of them goes in this repo or in a chat.
4. Put the limits in the `config` table, under `phone_code_limits`: `number`, `device` and `everyone`, each with an `hour` and a `day`. The real values stay out of this repo. Until they are there, no code is sent.
5. Deploy `send-code` with `--no-verify-jwt`.
6. Turn on the hook, then phone sign-in with phone confirmations. Never turn on phone sign-in without the hook: our limits would not apply.
7. Under Authentication, Rate Limits, raise the texts per hour above ours. Supabase's own limit starts at 30.

## Google sign-in

Google's client ID and secret are in Supabase, under Authentication, Providers. Under Authentication, URL Configuration, the redirect addresses include `strae://sign-in`. Keep it there, or Google's page sends people to a website instead of back to the app. While the Google project is in testing, only its listed test users can sign in.
