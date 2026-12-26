import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import {
  keyLabel,
  planningCenterArrangementUrl,
  songFileGroups,
} from "@pcobooster/planning-center-models/song-detail";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import { cn } from "cn";
import { Link2, Paperclip, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useRef, useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { AddLinkDialog } from "@/components/songs/add-link-dialog";
import {
  PlanningCenterLink,
  RowGroup,
  RowsSkeleton,
  SectionCard,
} from "@/components/songs/song-card";
import { AddingFileRow, SongFileRow } from "@/components/songs/song-file-row";
import { SongFileViewer } from "@/components/songs/song-file-viewer";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useChordChartEditAccess } from "@/hooks/use-chord-chart-access";
import {
  AddingFile,
  useAddSongFiles,
  useRemoveSongFile,
  useRemovingFileIds,
} from "@/hooks/use-edit-song-files";
import type { FileTarget } from "@/hooks/use-edit-song-files";
import {
  useOpenSongAttachment,
  useSongAttachments,
} from "@/hooks/use-song-attachments";
import type { SongAttachment } from "@/hooks/use-song-attachments";
import { readFailureOf } from "@/lib/load-failure";

/** Files shown before "Show all", so a key's stems don't push the schedule off the screen. */
const FILE_PREVIEW_ROWS = 6;

const EVERY_KEY: FileTarget = { keyId: null, label: "Every key" };

type AddFiles = (files: readonly File[], keyId: string | null) => void;

/** Adds files, asking which keys they are for when the arrangement has more than one, or a link. */
const AddButton = ({
  targets,
  onAdd,
  onAddLink,
}: {
  targets: readonly FileTarget[];
  onAdd: AddFiles;
  onAddLink: React.ComponentProps<typeof AddLinkDialog>["onAdd"];
}) => {
  const input = useRef<HTMLInputElement>(null);
  const target = useRef(EVERY_KEY);
  const [linking, setLinking] = useState(false);
  return (
    <>
      <Input
        ref={input}
        type="file"
        multiple
        hidden
        aria-label="Files to add"
        onChange={(event) => {
          onAdd([...(event.target.files ?? [])], target.current.keyId);
          // Choosing the same file again should add it again.
          event.target.value = "";
        }}
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="sm" aria-label="Add files" />}
        >
          <Plus aria-hidden />
          Add
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {targets.map((option) => (
            <DropdownMenuItem
              key={option.label}
              onClick={() => {
                target.current = option;
                input.current?.click();
              }}
            >
              <Paperclip aria-hidden />
              {targets.length === 1
                ? "Files"
                : `Files for ${option.keyId === null ? "every key" : option.label}`}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem
            onClick={() => {
              setLinking(true);
            }}
          >
            <Link2 aria-hidden />
            Link
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AddLinkDialog
        open={linking}
        onOpenChange={setLinking}
        targets={targets}
        onAdd={onAddLink}
      />
    </>
  );
};

const holdsFiles = (event: React.DragEvent): boolean =>
  event.dataTransfer.types.includes("Files");

/** One place to let go of dragged files. */
const DropZone = ({
  target,
  onAdd,
}: {
  target: FileTarget;
  onAdd: AddFiles;
}) => {
  const [over, setOver] = useState(false);
  return (
    <div
      className={cn(
        "border-border flex flex-1 items-center justify-center rounded-lg border border-dashed text-sm font-medium",
        over && "border-ring bg-muted"
      )}
      onDragEnter={() => {
        setOver(true);
      }}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={(event) => {
        onAdd([...event.dataTransfer.files], target.keyId);
      }}
    >
      {target.label}
    </div>
  );
};

/** Lets files be dropped anywhere on the card, once per target. */
const FileDrop = ({
  targets,
  onAdd,
  children,
}: {
  targets: readonly FileTarget[];
  onAdd: AddFiles;
  children: ReactNode;
}) => {
  const [dragging, setDragging] = useState(false);
  return (
    <div
      className="relative"
      onDragEnter={(event) => {
        if (holdsFiles(event)) {
          setDragging(true);
        }
      }}
      onDragOver={(event) => {
        if (holdsFiles(event)) {
          // Without this the browser opens the file instead.
          event.preventDefault();
        }
      }}
      onDragLeave={(event) => {
        const { relatedTarget } = event;
        if (
          !(relatedTarget instanceof Node) ||
          !event.currentTarget.contains(relatedTarget)
        ) {
          setDragging(false);
        }
      }}
      onDrop={(event) => {
        if (holdsFiles(event)) {
          event.preventDefault();
          setDragging(false);
        }
      }}
    >
      {children}
      {dragging ? (
        <div className="bg-card absolute inset-0 flex gap-2 rounded-xl p-2">
          {targets.map((target) => (
            <DropZone key={target.label} target={target} onAdd={onAdd} />
          ))}
        </div>
      ) : null}
    </div>
  );
};

/**
 * Files people uploaded to the arrangement and its keys, grouped as Planning Center groups
 * them: the arrangement's own (every key), then the chosen key's. Planning Center's own chord
 * chart and lyrics renders are listed too, as Planning Center lists them.
 */
export const FilesCard = ({
  songId,
  arrangement,
  chartKey,
}: {
  songId: string;
  arrangement: ChordChartArrangement;
  chartKey: KeyOption | null;
}) => {
  const files = useSongAttachments(songId, arrangement.id);
  const openAttachment = useOpenSongAttachment(songId, arrangement.id);
  const { adding, add, addLink } = useAddSongFiles(songId, arrangement.id);
  const remove = useRemoveSongFile(songId, arrangement.id);
  const removing = useRemovingFileIds();
  const canEdit =
    useChordChartEditAccess() === "editor" && !arrangement.archived;
  const [viewing, setViewing] = useState<SongAttachment | null>(null);
  let body: ReactNode = <RowsSkeleton label="Loading files" />;
  const failure = readFailureOf([files]);
  if (failure !== null) {
    body = (
      <div className="px-3.5 py-3">
        <InlineRetry label="Couldn’t load files." failure={failure} />
      </div>
    );
  } else if (files.data !== undefined) {
    const groups = songFileGroups(
      [
        ...adding,
        ...files.data.attachments.filter(({ id }) => !removing.has(id)),
      ],
      arrangement.keys,
      chartKey?.id ?? null
    );
    body =
      groups.length === 0 && !files.data.truncated ? (
        <p className="text-muted-foreground px-3.5 py-3 text-sm">No files</p>
      ) : (
        <div className="divide-border/60 flex flex-col divide-y">
          {groups.map((group) => (
            <RowGroup
              key={group.id}
              label={group.id === "arrangement" ? "Every key" : group.label}
              accessibleLabel={`${group.label} files`}
              rows={group.files}
              previewRows={FILE_PREVIEW_ROWS}
              rowKey={({ id }) => id}
              renderRow={(row) =>
                row instanceof AddingFile ? (
                  <AddingFileRow name={row.name} />
                ) : (
                  <SongFileRow
                    songId={songId}
                    arrangementId={arrangement.id}
                    attachment={row}
                    onOpen={openAttachment}
                    onView={setViewing}
                    onRemove={canEdit ? remove : undefined}
                  />
                )
              }
            />
          ))}
          {files.data.truncated ? (
            <p className="text-muted-foreground px-3.5 py-2.5 text-xs">
              Some files aren’t listed ·{" "}
              <PlanningCenterLink
                href={planningCenterArrangementUrl(songId, arrangement.id)}
              >
                Open in Planning Center
              </PlanningCenterLink>
            </p>
          ) : null}
        </div>
      );
  }
  const targets =
    chartKey === null || arrangement.keys.length < 2
      ? [EVERY_KEY]
      : [EVERY_KEY, { keyId: chartKey.id, label: keyLabel(chartKey) }];
  const card = (
    <SectionCard
      label="Files"
      icon={Paperclip}
      action={
        canEdit ? (
          <AddButton targets={targets} onAdd={add} onAddLink={addLink} />
        ) : undefined
      }
    >
      {body}
      <SongFileViewer
        songId={songId}
        arrangementId={arrangement.id}
        attachment={viewing}
        name={viewing?.name ?? ""}
        onOpenOriginal={(attachment) => {
          void openAttachment(attachment);
        }}
        onClose={() => {
          setViewing(null);
        }}
      />
    </SectionCard>
  );
  return canEdit ? (
    <FileDrop targets={targets} onAdd={add}>
      {card}
    </FileDrop>
  ) : (
    card
  );
};
