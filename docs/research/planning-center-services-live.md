# Planning Center Services LIVE

Observed on 2026-12-24 in the sandbox organization (`docs/planning-center-sandbox.md`) with throwaway plans, deleted afterward. The live view (`plans/{id}/live` in the web app) depends on these.

- **Don't read `plans/{id}/live` to follow a service.** After the first GET, a plan with no ItemTimes had one per non-header item per service time. Reading `plans/{id}/items?include=item_times` creates nothing and says the same.
- **The item on now** is the ItemTime with `live_start_at` and no `live_end_at`. There is at most one. Count down from `live_start_at` plus the Item's `length`; the ItemTime's own `length` is 0 while it runs, then the seconds it took.
- **ItemTimes alone don't mean LIVE is running.** Taking control creates them with no start.
- **No open item** means not started, between services, or finished. Tell them apart by which plan times have ItemTimes with a start.
- **Order:** headers are skipped; items before the service are stepped through, in every service. After a service's last item nothing is open, and the next step starts the next service time.
- **Going back** clears the start of the item left and reopens the earlier one with its original start.
- **Releasing control** leaves the current item open, so an operator who walks away leaves an item running forever.
- **Plan times:** starting LIVE sets both `live_starts_at` and `live_ends_at`, so an end is not a finish; `recorded` is. LIVE also rewrites the time's planned `ends_at` to the total of the in-service items.
- **Cost:** one request per read, about 140 ms.

Not checked: what a volunteer's token can read.
