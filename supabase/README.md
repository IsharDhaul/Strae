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

Every migration up to `20261226190000` is in it. After adding one there, check that its recorded version matches the number in the file name. If a tool recorded the time it ran instead, the next push would run the same file again.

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
