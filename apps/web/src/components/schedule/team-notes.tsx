import type { PlanItemNote } from "@pcobooster/planning-center-models/types";

/** Notes for the teams, each after its team's name, as Planning Center keeps them. */
export const TeamNotes = ({ notes }: { notes: readonly PlanItemNote[] }) =>
  notes.length === 0 ? null : (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs">
      {notes.map((note) => (
        <div key={note.id} className="col-span-full grid grid-cols-subgrid">
          <dt className="max-w-28 truncate font-medium">{note.category}</dt>
          <dd className="text-muted-foreground whitespace-pre-line">
            {note.content}
          </dd>
        </div>
      ))}
    </dl>
  );
