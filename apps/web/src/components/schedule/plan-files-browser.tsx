import {
  fileBelongsToItem,
  filesInOtherKeys,
} from "@pcobooster/client/song-files";
import type { OtherKeys, OwnPart } from "@pcobooster/client/song-files";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { matchesSearchText } from "@pcobooster/planning-center-models/search-text";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import {
  ChevronRight,
  Files,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from "lucide-react";
import { useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { NoResultsNotice } from "@/components/no-results-notice";
import { FileKeyNote } from "@/components/schedule/file-key-note";
import { PlanFileIcon } from "@/components/schedule/plan-file-icon";
import { paneBarClassName } from "@/components/schedule/plan-file-pane-bar";
import {
  PhoneHeading,
  PlanFileViewer,
} from "@/components/schedule/plan-file-viewer";
import type { ViewerHeading } from "@/components/schedule/plan-file-viewer";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldTitle } from "@/components/ui/field";
import { HoverLabel } from "@/components/ui/hover-card";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Item } from "@/components/ui/item";
import { Panel, PanelHeading } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { useAllPlanFiles } from "@/hooks/use-all-plan-files";
import { useVoiceParts } from "@/hooks/use-voice-parts";
import type { LoadFailure } from "@/lib/load-failure";
import {
  continuingFile,
  fileGroupLabel,
  fileSectionLabel,
  groupPlanFiles,
  orderedPlanFiles,
  sectionPlanFiles,
} from "@/lib/plan-files";
import type { PlanFileSection } from "@/lib/plan-files";
import { cn } from "@/lib/utils";

interface Props {
  serviceTypeId: string;
  planId: string;
  items: PlanItem[];
  item?: PlanItem;
}

interface WorkspaceProps extends Props {
  /** Inside the file dialog, which owns the title and close button. */
  embedded?: boolean;
  /** The dialog's song: phones show it, and a close button, in the pane's own bar. */
  heading?: ViewerHeading;
  /** The file chosen on the song before, whose counterpart opens first. */
  continueFrom?: PlanFile;
  onChoose?: (file: PlanFile) => void;
}

/** Search only earns its space when there are enough files to hunt through. */
const SEARCH_THRESHOLD = 12;

const CloseButton = ({ className }: { className?: string }) => (
  <DialogClose
    render={<Button variant="ghost" size="icon-sm" className={className} />}
    aria-label="Close"
  >
    <X />
  </DialogClose>
);

/** The file pane's close: always on its own, on phones only inside a dialog with a heading. */
const paneClose = (embedded: boolean, heading: ViewerHeading | undefined) => {
  if (!embedded) {
    return <CloseButton />;
  }
  return heading ? <CloseButton className="sm:hidden" /> : null;
};

/** Desktop only: hides the list so the file fills the dialog. Phones already show one pane. */
const ListToggle = ({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) => {
  const label = open ? "Hide files" : "Show files";
  return (
    <HoverLabel
      label={label}
      side="bottom"
      trigger={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-expanded={open}
          className="absolute top-2 left-3 z-10 max-sm:hidden"
          onClick={onToggle}
        />
      }
    >
      {open ? <PanelLeftClose /> : <PanelLeftOpen />}
    </HoverLabel>
  );
};

const FileRow = ({
  file,
  otherKey,
  current,
  onSelect,
}: {
  file: PlanFile;
  otherKey: string | undefined;
  current: boolean;
  onSelect: (file: PlanFile) => void;
}) => (
  <li>
    <Item
      size="row"
      variant={current ? "muted" : "default"}
      render={
        <button
          type="button"
          aria-label={
            otherKey === undefined ? file.name : `${file.name}, in ${otherKey}`
          }
        />
      }
      aria-current={current ? "true" : undefined}
      onClick={() => {
        onSelect(file);
      }}
    >
      <PlanFileIcon
        file={file}
        className="text-muted-foreground size-3.5 shrink-0"
      />
      <span className={cn("truncate", current && "font-medium")}>
        {file.name}
      </span>
      <FileKeyNote otherKey={otherKey} />
    </Item>
  </li>
);

const FileRows = ({
  files,
  otherKeys,
  shown,
  onSelect,
}: {
  files: PlanFile[];
  otherKeys: OtherKeys;
  shown: PlanFile | null;
  onSelect: (file: PlanFile) => void;
}) => (
  <ul>
    {files.map((file) => (
      <FileRow
        key={file.id}
        file={file}
        otherKey={otherKeys.get(file.id)}
        current={shown?.id === file.id}
        onSelect={onSelect}
      />
    ))}
  </ul>
);

/** Mix parts can run to dozens per song, so they fold away until wanted. */
const MixParts = ({
  files,
  otherKeys,
  shown,
  onSelect,
}: {
  files: PlanFile[];
  otherKeys: OtherKeys;
  shown: PlanFile | null;
  onSelect: (file: PlanFile) => void;
}) => (
  <Collapsible
    defaultOpen={files.some((file) => file.id === shown?.id)}
    className="group/mix"
  >
    <CollapsibleTrigger
      render={
        <Item
          size="row"
          render={
            <button
              type="button"
              aria-label={`${fileSectionLabel.mix}, ${String(files.length)} parts`}
            />
          }
        />
      }
    >
      <ChevronRight
        aria-hidden
        className="text-muted-foreground size-3.5 shrink-0 group-data-[open]/mix:rotate-90"
      />
      <span className="flex-1">{fileSectionLabel.mix}</span>
      <span className="text-muted-foreground text-xs tabular-nums">
        {files.length}
      </span>
    </CollapsibleTrigger>
    <CollapsibleContent className="ml-3">
      <FileRows
        files={files}
        otherKeys={otherKeys}
        shown={shown}
        onSelect={onSelect}
      />
    </CollapsibleContent>
  </Collapsible>
);

/** One song's files. Headings only when they separate more than one section. */
const FileSections = ({
  sections,
  otherKeys,
  labeled,
  shown,
  onSelect,
}: {
  sections: PlanFileSection[];
  otherKeys: OtherKeys;
  labeled: boolean;
  shown: PlanFile | null;
  onSelect: (file: PlanFile) => void;
}) => (
  <>
    {sections.map(({ section, files }) =>
      section === "mix" ? (
        <MixParts
          key={section}
          files={files}
          otherKeys={otherKeys}
          shown={shown}
          onSelect={onSelect}
        />
      ) : (
        <section key={section} aria-label={fileSectionLabel[section]}>
          {labeled && sections.length > 1 ? (
            <h3 className="text-muted-foreground px-2 pt-3 pb-1 text-xs">
              {fileSectionLabel[section]}
            </h3>
          ) : null}
          <FileRows
            files={files}
            otherKeys={otherKeys}
            shown={shown}
            onSelect={onSelect}
          />
        </section>
      )
    )}
  </>
);

const ListSkeleton = () => (
  <div className="flex flex-col gap-3 px-2 py-2" aria-hidden>
    {["a", "b", "c", "d"].map((key) => (
      <Skeleton key={key} variant="text" className="h-3.5 w-3/4" />
    ))}
  </div>
);

const FileList = ({
  title,
  embedded,
  heading,
  files,
  otherKeys,
  ownPart,
  items,
  item,
  pending,
  shown,
  onSelect,
}: {
  title: string;
  embedded: boolean;
  heading: ViewerHeading | undefined;
  files: PlanFile[];
  otherKeys: OtherKeys;
  ownPart: OwnPart;
  items: PlanItem[];
  item: PlanItem | undefined;
  pending: boolean;
  shown: PlanFile | null;
  onSelect: (file: PlanFile) => void;
}) => {
  const [search, setSearch] = useState("");
  const visible = files.filter((file) =>
    matchesSearchText(search, file.name, fileGroupLabel(file, items))
  );
  return (
    <>
      {embedded ? null : (
        <div className={paneBarClassName({ atTop: true, insetStart: true })}>
          <h2 className="flex-1 truncate px-1 text-sm font-medium">{title}</h2>
          <CloseButton className="sm:hidden" />
        </div>
      )}
      {embedded && heading ? (
        <div className={cn(paneBarClassName({ atTop: false }), "sm:hidden")}>
          <PhoneHeading heading={heading} />
          <CloseButton />
        </div>
      ) : null}
      {files.length >= SEARCH_THRESHOLD ? (
        <InputGroup className="mx-3 mb-2 w-auto">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Search files"
            placeholder="Search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </InputGroup>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5">
        {pending ? <ListSkeleton /> : null}
        {item ? (
          <FileSections
            sections={sectionPlanFiles(visible, otherKeys, ownPart)}
            otherKeys={otherKeys}
            labeled
            shown={shown}
            onSelect={onSelect}
          />
        ) : (
          groupPlanFiles(visible, items).map((group) => (
            <section key={group.label} aria-label={group.label}>
              <h3 className="text-muted-foreground truncate px-2 pt-3 pb-1 text-xs">
                {group.label}
              </h3>
              <FileSections
                sections={sectionPlanFiles(group.files, otherKeys, ownPart)}
                otherKeys={otherKeys}
                labeled={false}
                shown={shown}
                onSelect={onSelect}
              />
            </section>
          ))
        )}
        {search.trim() !== "" && visible.length === 0 ? (
          <p className="text-muted-foreground px-2 py-4 text-sm">
            No matches
            <NoResultsNotice />
          </p>
        ) : null}
      </div>
    </>
  );
};

const NoFile = ({
  failure,
  loading,
  closable,
  heading,
}: {
  failure: LoadFailure | null;
  loading: boolean;
  closable: boolean;
  heading: ViewerHeading | undefined;
}) => (
  <div className="flex flex-1 flex-col">
    {closable ? (
      <div className="flex justify-end p-2">
        <CloseButton />
      </div>
    ) : null}
    {heading ? (
      <div className={cn(paneBarClassName({ atTop: false }), "sm:hidden")}>
        <PhoneHeading heading={heading} />
        <CloseButton />
      </div>
    ) : null}
    <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-3 text-sm">
      {failure === null ? null : (
        <InlineRetry label="Couldn’t load files." failure={failure} />
      )}
      {!loading && failure === null ? "No files" : null}
    </div>
  </div>
);

/** The file list beside the open file. Inside a song dialog, one tab's share of the files. */
export const PlanFilesWorkspace = ({
  serviceTypeId,
  planId,
  items,
  item,
  embedded = false,
  heading,
  continueFrom,
  onChoose,
}: WorkspaceProps) => {
  const {
    files: loaded,
    loading,
    failure,
  } = useAllPlanFiles(serviceTypeId, planId);
  const pending = loading && loaded.length === 0;
  const otherKeys = filesInOtherKeys(loaded, items);
  const { voiceParts, ownPart } = useVoiceParts(planId, loaded);
  const files = orderedPlanFiles(
    item === undefined
      ? loaded
      : loaded.filter((file) => fileBelongsToItem(file, item)),
    items,
    otherKeys,
    ownPart
  );
  // Stepping to the next song reopens the same part or chart, on phones too.
  const [chosen, setChosen] = useState<PlanFile | null>(() =>
    continuingFile(files, continueFrom, voiceParts)
  );
  const [listOpen, setListOpen] = useState(true);
  // Desktop opens on the first file; phones start on the list until one is chosen.
  const shown = chosen ?? files[0] ?? null;
  const choose = (file: PlanFile) => {
    setChosen(file);
    onChoose?.(file);
  };
  const showList = files.length > 1 || pending;
  const title = item ? item.title : "Files";
  const back = () => {
    setChosen(null);
  };

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      {embedded ? null : <DialogTitle className="sr-only">{title}</DialogTitle>}
      {showList && !embedded ? (
        // One toggle outside both panes, so it never moves between open and closed.
        <ListToggle
          open={listOpen}
          onToggle={() => {
            setListOpen((open) => !open);
          }}
        />
      ) : null}
      {showList ? (
        <nav
          aria-label="Files"
          className={cn(
            "flex min-h-0 w-full flex-col sm:w-60 sm:shrink-0 sm:border-r",
            embedded ? "py-1.5" : "pb-safe-3",
            chosen !== null && "max-sm:hidden",
            !listOpen && "sm:hidden"
          )}
        >
          <FileList
            title={title}
            embedded={embedded}
            heading={heading}
            files={files}
            otherKeys={otherKeys}
            ownPart={ownPart}
            items={items}
            item={item}
            pending={pending}
            shown={shown}
            onSelect={choose}
          />
        </nav>
      ) : null}
      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-1 flex-col",
          showList && chosen === null && "max-sm:hidden"
        )}
      >
        {shown === null ? (
          <NoFile
            failure={failure}
            loading={loading}
            closable={!embedded}
            heading={heading}
          />
        ) : (
          <PlanFileViewer
            key={shown.id}
            serviceTypeId={serviceTypeId}
            planId={planId}
            file={shown}
            onBack={showList ? back : undefined}
            insetStart={showList && !listOpen}
            atTop={!embedded}
            heading={heading}
            trailing={paneClose(embedded, heading)}
          />
        )}
      </div>
    </div>
  );
};

/**
 * An item's files in its details pane, by section, the way Planning Center lists them.
 * Choosing one opens it in the file dialog. A song shows placeholder rows while the plan's files
 * load, so "loading" never reads as "no files"; absent for items with none.
 */
export const PlanItemFiles = ({
  serviceTypeId,
  planId,
  item,
  onOpen,
}: {
  serviceTypeId: string;
  planId: string;
  item: PlanItem;
  onOpen: (file: PlanFile) => void;
}) => {
  const { files, loading, failure } = useAllPlanFiles(serviceTypeId, planId);
  const { ownPart } = useVoiceParts(planId, files);
  const own = files.filter((file) => fileBelongsToItem(file, item));
  if (own.length === 0 && loading && failure === null && item.song) {
    return (
      <Field>
        <FieldTitle>Files</FieldTitle>
        <div aria-busy className="flex flex-col gap-2">
          <span className="sr-only">Loading files</span>
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      </Field>
    );
  }
  if (failure !== null) {
    return (
      <Field>
        <FieldTitle>Files</FieldTitle>
        <InlineRetry label="Couldn’t load files." failure={failure} />
      </Field>
    );
  }
  if (own.length === 0) {
    return null;
  }
  const otherKeys = filesInOtherKeys(own, [item]);
  return (
    <Field>
      <FieldTitle>Files</FieldTitle>
      {/* Rows inset their text, so the list sits out to align it with the title. */}
      <div className="-mx-2 -mt-2">
        <FileSections
          sections={sectionPlanFiles(own, otherKeys, ownPart)}
          otherKeys={otherKeys}
          labeled
          shown={null}
          onSelect={onOpen}
        />
      </div>
    </Field>
  );
};

export const PlanFilesBrowser = (props: Props) => (
  <Dialog>
    {props.item ? (
      <DialogTrigger
        render={<Button variant="outline" size="sm" className="self-start" />}
      >
        <Files /> Files
      </DialogTrigger>
    ) : (
      <Panel>
        <PanelHeading
          icon={<Files />}
          title="Files"
          action={
            <DialogTrigger render={<Button variant="ghost" size="sm" />}>
              Browse
              <ChevronRight aria-hidden data-icon="inline-end" />
            </DialogTrigger>
          }
        />
      </Panel>
    )}
    <DialogContent variant="viewer" showCloseButton={false}>
      {/* Mounted per open, so each visit starts fresh on the first file. */}
      <PlanFilesWorkspace {...props} />
    </DialogContent>
  </Dialog>
);
