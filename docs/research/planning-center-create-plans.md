# Planning Center `create_plans`

Observed on 2026-12-24 against the sandbox organization (`docs/planning-center-sandbox.md`), with every created record deleted afterward. New plan (`plansService.createPlan`) depends on these.

`POST /services/v2/service_types/{id}/create_plans` takes `count`, `base_date`, `copy_items`, `copy_notes`, and `copy_people`, and answers 200 with a list of the plans.

- **Source plan:** `relationships.plan.data` is one `{ type: "Plan", id }`. The title, order, and notes are copied.
- **Source template:** `relationships.template.data` must be a list, `[{ type: "PlanTemplate", id }]`. A single object also answers 200 but creates an empty plan. The title stays null.
- **Blank:** all three copy flags false and no relationships.
- **Times** come from the target service type's other plans, never from the source. A service type without dated plans gets a plan with no times: `base_date` is ignored and its `sort_date` is the current time.
- **`base_date`** may fall on any weekday.
- **Needed positions** are not copied. They are opened afterwards, from Lineup ("Open 12 usual spots"): `POST .../plans/{id}/needed_positions` takes `quantity` and the relationships `team` and `team_position`, and answered 201 in the sandbox on 2026-12-26. It refuses a `time`, and a team split by service time was not tried, so those teams are left out. We always send `copy_people: false`, so nobody is scheduled without a check on whether they are free.
- **`count` above 1:** later plans fill in seconds after the response, so create several dates with one request each.
