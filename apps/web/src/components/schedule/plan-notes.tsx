import type { PlanNoteCategory } from "@pcobooster/contracts/http/catalog";
import { StickyNote } from "lucide-react";
import type { ReactNode } from "react";

import { Panel, PanelBody, PanelHeading } from "@/components/ui/panel";
import { ReplayMask } from "@/lib/replay-mask";
import { cn } from "@/lib/utils";

/** The plan's own notes by category, each with the teams it is for. Leaders name people here. */
export const PlanNotes = ({
  categories,
  surface,
}: {
  categories: readonly PlanNoteCategory[];
  surface: "screen" | "paper";
}) => (
  <div
    className={cn(
      "flex flex-col text-sm",
      surface === "screen" ? "divide-border/60 divide-y" : "gap-3"
    )}
  >
    {categories.map(({ id, name, notes }) => (
      <section
        key={id}
        className={cn(
          "flex min-w-0 flex-col gap-2",
          surface === "screen" && "px-3.5 py-3"
        )}
      >
        {name === "" ? null : (
          <h3 className="-mb-1.5 font-semibold">
            <ReplayMask>{name}</ReplayMask>
          </h3>
        )}
        {notes.map((note) => (
          <div key={note.id} className="break-inside-avoid">
            <ReplayMask className="block wrap-break-word whitespace-pre-line">
              {note.content}
            </ReplayMask>
            {note.teams.length === 0 ? null : (
              <p className="text-muted-foreground mt-0.5 text-xs">
                For {note.teams.join(", ")}
              </p>
            )}
          </div>
        ))}
      </section>
    ))}
  </div>
);

export const PlanNotesPanel = ({ children }: { children: ReactNode }) => (
  <Panel>
    <PanelHeading icon={<StickyNote />} title="Notes" />
    <PanelBody>{children}</PanelBody>
  </Panel>
);
