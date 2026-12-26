# Handling removal requests

What a person does when someone asks for something to be taken down. The public side is the website in [`site/`](../site/README.md). This file is written from US law as read on December 25, 2026, by Claude. A lawyer has not checked it.

**Nothing sends an alert yet.** Until it does, someone has to open the `removal_requests` table in the Supabase dashboard every day and read the safety and copyright inboxes. Agree who, and who covers for them, before testers can post.

Never paste a request into an AI tool. It holds a name and contact details (hard rule 6).

## Every request

1. Work from the earliest `due_at` with an empty `handled_at`. That is 48 hours after the request arrived. A request sent by email gets the same 48 hours.
2. Do what its kind needs, below.
3. Email the person, with their reference, to say what was removed, or why not.
4. Fill in `handled_at` and `outcome`.

## Intimate image

Do these first. The TAKE IT DOWN Act gives us 48 hours at most.

1. **If `shows_minor` is true, or the person looks under 18,** follow Child safety below instead.
2. Find the clip and take it down. If the request is complete and honest on its face, take it down first and ask questions after.
3. Look for identical copies and take those down too.
4. Don't tell the uploader who asked.

## Copyright

1. Check the request names the work, the clip and the person, and find the clip.
2. Take the clip down.
3. Tell the uploader, send them the claim, and point them to the counter-notice steps on the copyright page. Record a strike.
4. **If a counter-notice comes,** send it to the person who made the claim. Put the clip back no sooner than 10 and no later than 14 business days after it arrived, unless they say they have filed a court case.

## Child safety

1. Take the clip, message or account out of view at once. **Don't download it, copy it, forward it or screenshot it,** not even to each other.
2. Report it to the National Center for Missing & Exploited Children through the [CyberTipline](https://report.cybertip.org/) as soon as reasonably possible. US law requires this once we know about it.
3. Keep what was reported, untouched and locked to the people who must handle it, for one year. Don't delete the account's data in that time, even if the person asks.
4. Close the account. Don't tell its owner about the report.

## Before testers can post

- [ ] The domain, the inboxes and the hosting exist, and the site is published with real details
- [ ] A test request from each form has reached us
- [ ] An alert reaches a person at once for an intimate-image request
- [ ] The copyright agent is registered with the [US Copyright Office](https://www.copyright.gov/dmca-directory/). It costs $6 and must be renewed every three years. The law's protection for copyright claims depends on it
- [ ] We are registered with NCMEC as a service that can report, and all three of us know the steps above
- [ ] A lawyer has read the upload terms, the pages and this file
- [ ] We have agreed how long to keep a handled request

## Where the rules come from

- Intimate images: [TAKE IT DOWN Act](https://www.govinfo.gov/content/pkg/PLAW-119publ12/html/PLAW-119publ12.htm) and the [FTC's guide](https://www.ftc.gov/business-guidance/resources/complying-take-it-down-act)
- Copyright: [Copyright Office on section 512](https://www.copyright.gov/512/) and the [agent rules](https://www.copyright.gov/title37/201/37cfr201-38.html)
- Child safety: [18 USC 2258A](https://www.law.cornell.edu/uscode/text/18/2258A)
