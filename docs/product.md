# Product

What Strae is, for the three of us and our Claudes. This file is public, so business details stay out. [The PRD](prd.md) is the source of truth.

## Who it is for

People aged roughly 16 to 30 planning a trip, alone or with friends. iPhone comes first.

## The problem

Travel ideas come from short videos, but a pile of liked clips is not a plan. Someone still has to work out where each place is, when it is open, how long it takes to get there and what fits the budget. In a group, they also have to get everyone to agree.

## The core loop

1. **Start.** The app opens on your globe, filled from the trips you have already taken. The travel feed is one tap away.
2. **Swipe.** A feed of nothing but travel.
3. **Like.** Each like says what you want to do and teaches the feed your taste.
4. **Plan.** The trip agent picks stops that match your likes and says why it chose each one. It only uses places from our own database.
5. **Check.** Our own code checks opening hours, travel time and budget. You never see a plan that has not passed.
6. **Go, alone or with friends.**

## What is in and out

[The PRD](prd.md), section 4, lists what is in Phase 1. [The Phase 1 plan](phase-1.md) says who builds it.

Already ruled out:

- Booking links in Phase 1
- Google Places data
- Scraping, or re-hosting a clip without its creator's license
- Plans that include a place we do not have in our database

## Promises the product keeps

- Money never affects what you see. Feed ranking and the trip agent have no access to commission, revenue or creator earnings.
- Names, emails, phone numbers and home addresses never go to an AI model.
- Under-18 accounts see no nightlife and no booking links, and cannot post publicly.
- Every clip has a license or opt-in record.

## Open questions

- **How much can Instagram give us?** Reels through our business account's API are the planned main source, but the API cannot search by place, and some reels come back without a video. Ishaan is testing about 20 creator accounts.
- **How do we get each creator's permission, and record it?** Every clip needs it before it reaches the feed.
- **How do we tag Instagram clips?** We never store the video, so tagging has to work without keeping a copy.
- **How sure do we need to be about age?** The under-18 rules depend on it, and today's plan is to ask at sign-up.
- **When do we test the privacy and under-18 rules automatically?** For now, only the itinerary validator and the ranking rule get tests.
