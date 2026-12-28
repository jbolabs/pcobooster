import { Users } from "@pcobooster/ui/icons";
import { useState } from "react";

import { DemoSelect, DemoTextInput } from "../ui/demo-control";
import { times } from "./fixtures";
import type { DemoTime } from "./fixtures";
import { OverviewCard } from "./overview-view";

import styles from "./product-demo.module.css";

const timeTypes = [
  { value: "rehearsal", label: "Rehearsal" },
  { value: "service", label: "Service" },
  { value: "other", label: "Other" },
] as const;

/** One time on a row, its name and type edited in place. */
const TimeRow = ({ time }: { time: DemoTime }) => {
  const [edit, setEdit] = useState<{ name?: string; type?: string }>({});
  const { name, type } = { ...time, ...edit };
  return (
    <li className={styles["time-row"]}>
      <strong>{time.day}</strong>
      <span className={styles["time-range"]}>
        {time.start} to {time.end}
      </span>
      <DemoTextInput
        label={`Name for ${time.day}, ${time.start}`}
        labelHidden
        quiet
        value={name}
        placeholder="Untitled time"
        onChange={(event) => {
          setEdit({ ...edit, name: event.target.value });
        }}
      />
      <DemoSelect
        label={`Type for ${name}`}
        labelHidden
        quiet
        value={type}
        options={timeTypes}
        onChange={(event) => {
          setEdit({ ...edit, type: event.target.value });
        }}
      />
      <span className={styles["time-people"]}>
        <Users aria-hidden size={14} />
        {time.people} people
      </span>
    </li>
  );
};

/** The plan's rehearsal and service times, each with who is scheduled for it. */
export const TimesView = () => (
  <OverviewCard title={`${times.length} times`}>
    <ul>
      {times.map((time) => (
        <TimeRow key={time.id} time={time} />
      ))}
    </ul>
  </OverviewCard>
);
