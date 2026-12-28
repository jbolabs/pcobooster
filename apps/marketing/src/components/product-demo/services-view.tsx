import { ChevronsUpDown, Search } from "@pcobooster/ui/icons";
import { useState } from "react";

import { DemoButton, DemoSearchInput } from "../ui/demo-control";
import { navigateDemo } from "./demo-model";
import { PageTitle, StatusDot } from "./demo-parts";
import { SAMPLE_PLAN_ID, servicePlans } from "./fixtures";
import type { DemoServicePlan } from "./fixtures";

import styles from "./product-demo.module.css";

const planLabel = (row: DemoServicePlan) =>
  `${row.serviceType}, ${row.weekday}, ${row.month} ${row.day}, 2026`;

/** The plan's title, then its series, the way the product joins them. */
const planDetail = (row: DemoServicePlan) =>
  row.series === null ? row.title : `${row.title} · ${row.series}`;

/** Only the sample plan has a workspace; it opens on its Order, as the product's do. */
const openPlan = (row: DemoServicePlan) => {
  if (row.id === SAMPLE_PLAN_ID) {
    navigateDemo({ view: "plan" });
  }
};

/** Every plan in one list under its month, with a day written once. */
const Agenda = ({ rows }: { rows: readonly DemoServicePlan[] }) => (
  <section className={styles.agenda} aria-label="October 2026">
    <h3>October 2026</h3>
    <ul className={styles["panel-list"]}>
      {rows.map((row, index) => {
        const sameDay = rows[index - 1]?.day === row.day;
        return (
          <li key={row.id}>
            <DemoButton
              variant="panel-row"
              aria-label={
                row.scheduled
                  ? `${planLabel(row)}: you are scheduled`
                  : planLabel(row)
              }
              onClick={() => {
                openPlan(row);
              }}
            >
              <span
                className={styles["agenda-date"]}
                data-repeated={sameDay ? "" : undefined}
              >
                {row.weekday} <strong>{row.day}</strong>
              </span>
              <span className={styles["service-text"]}>
                <strong>{row.serviceType}</strong>
                <span>{planDetail(row)}</span>
              </span>
              {row.scheduled ? (
                <span className={styles["on-badge"]}>
                  <StatusDot tone="confirmed" />
                  <span>You’re on</span>
                </span>
              ) : null}
            </DemoButton>
          </li>
        );
      })}
    </ul>
  </section>
);

/** Services: every upcoming plan by day, with the ones the visitor is on marked. */
export const ServicesView = () => {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const rows = servicePlans.filter((row) =>
    `${row.serviceType} ${planDetail(row)} ${row.weekday} ${row.month} ${row.day}`
      .toLowerCase()
      .includes(normalized)
  );
  return (
    <div className={styles.page}>
      <PageTitle title="Services" />
      <div className={styles["services-filters"]}>
        <DemoSearchInput
          icon={<Search aria-hidden size={15} />}
          placeholder="Search plans, series, or dates"
          aria-label="Search services and plans"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
        <span className={styles["type-filter"]}>
          All types
          <ChevronsUpDown aria-hidden size={15} />
        </span>
      </div>
      {rows.length === 0 ? (
        <p className={styles.empty}>No plans match “{query.trim()}”.</p>
      ) : (
        <Agenda rows={rows} />
      )}
    </div>
  );
};
