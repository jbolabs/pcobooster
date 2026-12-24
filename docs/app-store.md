# App Store listing

What App Store Connect holds for PCOBooster (`com.pcobooster.ios`, app 6818445756). Change it here first, then there.

## Listing

| Field | Value |
| --- | --- |
| Name | PCOBooster |
| Subtitle | Plan services, fill teams |
| Category | Productivity |
| Price | Free |
| Support URL | https://pcobooster.com/support |
| Marketing URL | https://pcobooster.com |
| Privacy policy URL | https://pcobooster.com/privacy |
| Keywords | worship,church,volunteer,schedule,setlist,chord,chart,rehearsal,ministry,band,roster,team |

Planning Center's [brand guidelines](https://www.planningcenter.com/brand-guidelines) allow "PCO" in a product name but not "Planning Center", and apply to app store titles. Never put "Planning Center", "official", or "partner" in the name, subtitle, or keywords, and never put its logo in the icon or screenshots' captions.

### Description

> Get Sunday ready from your phone. PCOBooster works with your Planning Center Services account and shows who is free, who has been serving, and where you still need help.
>
> FILL YOUR TEAMS See open positions on a plan and people who can serve, with their availability and how often they've served lately.
>
> KEEP THE PLAN CURRENT Open the order of service, edit items, and check times and who's on. Changes save straight to Planning Center.
>
> FIND EVERY SONG Read chord charts, open PDFs, and play attached files.
>
> KNOW YOUR PEOPLE See when someone last served, what's next for them, and when they're away.
>
> PCOBooster needs a Planning Center Services account. You have the same permissions as you do there.
>
> PCOBooster is independently built. It is not affiliated with or endorsed by Planning Center.

## App Privacy answers

Nothing is used for tracking. Everything below is linked to the person's account. `apps/mobile/scripts/privacy-manifest.ts` declares the same list; keep the two and [the privacy policy](https://pcobooster.com/privacy) in step.

| Data | Why |
| --- | --- |
| Name, email address, user ID | App functionality, analytics |
| Customer support (feedback) | App functionality |
| Other user content (scheduling changes in the activity log) | App functionality |
| Product interaction | App functionality, analytics |
| Crash data, other diagnostic data | App functionality |

## Notes for review

> PCOBooster is a client for Planning Center Services, which churches use to plan services and schedule volunteers. People sign in with the Planning Center account their church already gave them, through Planning Center's own OAuth page. There is no other account to create, so guideline 4.8's exception for clients of a specific third-party service applies.
>
> The demo account belongs to a test organization with fictional people. Every feature works, and changes are safe to make.
>
> To try it: sign in, open a plan under Services, open Assign, and choose a person for the open Keys position. Songs has a chord chart. Account (top corner) has Delete Account.
>
> Planning Center permits third-party apps through its public API: https://www.planningcenter.com/developer-terms. Its brand guidelines permit "PCO" in product names: https://www.planningcenter.com/brand-guidelines
>
> The app is free, with no purchases.

Put the demo login only in App Store Connect's sign-in fields. It must be a Planning Center login in the sandbox organization ([planning-center-sandbox.md](planning-center-sandbox.md)), whose fixed plan dates need to be in the future when Apple reviews.

## Screenshots

Fictional data only. iPhone at 1206 × 2622 and iPad 13-inch at 2064 × 2752 ([Apple's sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)).
