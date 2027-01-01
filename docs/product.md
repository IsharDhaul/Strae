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
5. **Check.** Our own code checks opening hours, travel time and budget. You never see a plan that has not passed. If we could not confirm the hours of a place you liked, the plan says so.
6. **Book.** A stop can link to a partner's page for its tour or ticket. Planned for Phase 1, not built yet.
7. **Go, alone or with friends.**

## What is in and out

[The PRD](prd.md), section 4, lists what is in Phase 1. [The Phase 1 plan](phase-1.md) says who builds it.

Already ruled out:

- Taking bookings or payments for them in the app. Booking links open the partner's own page
- Google Places data
- Scraping, or re-hosting a clip without its creator's license. The one exception is reading hours and ticket prices from a venue's own website
- Plans that include a place we do not have in our database

## Promises the product keeps

- Money never affects what you see. Feed ranking and the trip agent have no access to commission, revenue or creator earnings.
- Names, emails, phone numbers and home addresses never go to an AI model.
- Under-18 accounts see no nightlife and no booking links, and cannot post publicly. Inside their own group's trip they do see a bar's or club's name, time and pin.
- Every clip has a license or opt-in record.

## Open questions

- **Will our own shorts be good enough?** Strae shorts from the automated builder are the main source of clips in Phase 1. Most use licensed footage, so the risk is that they look generic or don't show the city they name. Animated shorts, agreed but not built, are for places with too little footage. The risk there is that people skip anything made with AI.
- **How do we sign creators, and record it?** Signed creators' uploads are the second source, and every clip needs a license record before it reaches the feed.
- **How sure do we need to be about age?** The under-18 rules depend on it, and today's plan is to ask at sign-up.
- **When do we test the privacy and under-18 rules automatically?** For now, only the itinerary validator and the ranking rule get tests.
