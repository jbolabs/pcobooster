import { planningCenterArrangementUrl } from "@pcobooster/planning-center-models/song-detail";
import {
  AudioLines,
  ChainLink,
  Clapperboard,
  File,
  FileMusic,
  FileText,
  Image,
  X,
} from "@pcobooster/ui/icons";
import type { Icon } from "@pcobooster/ui/icons";
import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Item, ItemMedia } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import type { SongAttachment } from "@/hooks/use-song-attachments";

const attachmentIcon: Record<SongAttachment["kind"], Icon> = {
  pdf: FileText,
  image: Image,
  audio: AudioLines,
  video: Clapperboard,
  document: FileText,
  link: ChainLink,
  other: File,
};

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;

const fileSizeLabel = (bytes: number | null): string | null => {
  if (bytes === null || bytes <= 0) {
    return null;
  }
  if (bytes >= BYTES_PER_MB) {
    return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / BYTES_PER_KB))} KB`;
};

const AttachmentRowContent = ({
  attachment,
  note,
}: {
  attachment: SongAttachment;
  note: string | null;
}) => {
  const Icon =
    attachment.chart === undefined
      ? attachmentIcon[attachment.kind]
      : FileMusic;
  const detail = note ?? fileSizeLabel(attachment.fileSize);
  return (
    <>
      <ItemMedia variant="icon">
        <Icon className="text-muted-foreground" aria-hidden />
      </ItemMedia>
      <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
      {detail === null ? null : (
        <span className="text-muted-foreground can-hover:group-focus-within/removable:opacity-0 can-hover:group-hover/removable:opacity-0 shrink-0 text-xs tabular-nums">
          {detail}
        </span>
      )}
    </>
  );
};

/**
 * A key's chord chart opens the chart page in that key; a link opens where it lives; a stored
 * PDF (Planning Center's lyrics sheet included) opens in the app's reader; any other stored file
 * opens from a fresh signed link.
 */
const AttachmentRow = ({
  songId,
  arrangementId,
  attachment,
  onOpen,
  onView,
}: {
  songId: string;
  arrangementId: string;
  attachment: SongAttachment;
  onOpen: (attachment: SongAttachment) => Promise<void>;
  onView: (attachment: SongAttachment) => void;
}) => {
  if (attachment.chart === "chord" && attachment.keyId !== null) {
    // Planning Center's chord chart for a key: the chart page shows it, in that key.
    return (
      <Item
        size="flush"
        render={
          <Link
            to="/songs/$songId/chart"
            params={{ songId }}
            search={{ arrangement: arrangementId, key: attachment.keyId }}
            aria-label={attachment.name}
          />
        }
      >
        <AttachmentRowContent attachment={attachment} note="Chart" />
      </Item>
    );
  }
  if (attachment.kind === "link" && attachment.linkUrl !== null) {
    return (
      <Item
        size="flush"
        render={
          <a
            href={attachment.linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={attachment.name}
          />
        }
      >
        <AttachmentRowContent attachment={attachment} note="Link" />
      </Item>
    );
  }
  if (!attachment.downloadable && !attachment.streamable) {
    // Licensed charts and the like: Planning Center shows them, this app can't.
    return (
      <Item
        size="flush"
        render={
          <a
            href={planningCenterArrangementUrl(songId, arrangementId)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${attachment.name}, in Planning Center`}
          />
        }
      >
        <AttachmentRowContent
          attachment={attachment}
          note="In Planning Center"
        />
      </Item>
    );
  }
  return (
    <Item
      size="flush"
      render={<button type="button" aria-label={attachment.name} />}
      onClick={() => {
        if (attachment.kind === "pdf" && attachment.downloadable) {
          onView(attachment);
          return;
        }
        void onOpen(attachment);
      }}
    >
      <AttachmentRowContent attachment={attachment} note={null} />
    </Item>
  );
};

/** A file on its way to Planning Center. */
export const AddingFileRow = ({ name }: { name: string }) => (
  <Item size="flush">
    <ItemMedia variant="icon">
      <Spinner aria-label="Adding" />
    </ItemMedia>
    <span className="text-muted-foreground min-w-0 flex-1 truncate">
      {name}
    </span>
  </Item>
);

/** A file's row, with a way to take it off the song for people who can. */
export const SongFileRow = ({
  onRemove,
  ...row
}: React.ComponentProps<typeof AttachmentRow> & {
  onRemove: ((attachment: SongAttachment) => void) | undefined;
}) => {
  const { attachment } = row;
  // With a mouse the button takes the file size's place; by touch it always shows beside it.
  // Planning Center draws its own charts from the song, so there is no file to remove.
  if (onRemove === undefined || attachment.chart !== undefined) {
    return <AttachmentRow {...row} />;
  }
  return (
    <div className="group/removable relative flex items-center">
      <div className="min-w-0 flex-1">
        <AttachmentRow {...row} />
      </div>
      <div className="can-hover:absolute can-hover:right-1.5 can-hover:opacity-0 can-hover:group-focus-within/removable:opacity-100 can-hover:group-hover/removable:opacity-100 shrink-0 max-md:pr-1.5">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove ${attachment.name}`}
          onClick={() => {
            onRemove(attachment);
          }}
        >
          <X className="text-muted-foreground" aria-hidden />
        </Button>
      </div>
    </div>
  );
};
