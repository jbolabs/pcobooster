import {
  ARRANGEMENT_NAME_MAX_LENGTH,
  KEY_NAME_MAX_LENGTH,
} from "@pcobooster/contracts/http/chord-charts";
import {
  ownKeyName,
  withoutEmoji,
} from "@pcobooster/planning-center-models/song-detail";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import { Pencil } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { usePersistOnClosePopover } from "@/hooks/use-persist-on-close-popover";

/** Names the arrangement and the key picked, saved as it closes. */
export const ArrangementNamesEditor = ({
  arrangementName,
  chartKey,
  onRenameArrangement,
  onRenameKey,
}: {
  arrangementName: string;
  /** Null when the arrangement has no other key to tell it from. */
  chartKey: KeyOption | null;
  onRenameArrangement: (name: string) => void;
  onRenameKey: (change: { keyId: string; name: string }) => void;
}) => {
  const id = useId();
  const saved = {
    arrangement: arrangementName,
    key: chartKey === null ? "" : ownKeyName(chartKey),
  };
  const [draft, setDraft] = useState(saved);
  const handleClose = () => {
    const arrangement = withoutEmoji(draft.arrangement).trim();
    const key = withoutEmoji(draft.key).trim();
    if (arrangement !== draft.arrangement.trim() || key !== draft.key.trim()) {
      toast.info("Planning Center can’t keep emoji, so they were left out.");
    }
    if (arrangement !== "" && arrangement !== saved.arrangement.trim()) {
      onRenameArrangement(arrangement);
    }
    if (chartKey !== null && key !== saved.key.trim()) {
      onRenameKey({ keyId: chartKey.id, name: key });
    }
  };
  const { open, handleOpenChange, contentRef } = usePersistOnClosePopover({
    onOpen: () => {
      setDraft(saved);
    },
    onClose: handleClose,
    enterToClose: true,
  });
  return (
    <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
      <ResponsivePopoverTrigger
        render={<Button variant="ghost" size="icon" aria-label="Rename" />}
      >
        <Pencil aria-hidden />
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        ref={contentRef}
        title="Names"
        align="start"
        className="w-72"
      >
        <div className="flex flex-col gap-3 p-4 max-md:px-3 max-md:pt-0 max-md:pb-3">
          <Field>
            <FieldLabel htmlFor={`${id}-arrangement`}>Arrangement</FieldLabel>
            <Input
              id={`${id}-arrangement`}
              autoComplete="off"
              enterKeyHint="done"
              maxLength={ARRANGEMENT_NAME_MAX_LENGTH}
              value={draft.arrangement}
              onChange={(event) => {
                setDraft({ ...draft, arrangement: event.target.value });
              }}
            />
          </Field>
          {chartKey === null ? null : (
            <Field>
              <FieldLabel htmlFor={`${id}-key`}>
                Key {chartKey.startingKey}
              </FieldLabel>
              <Input
                id={`${id}-key`}
                autoComplete="off"
                enterKeyHint="done"
                maxLength={KEY_NAME_MAX_LENGTH}
                placeholder="Whose key it is"
                value={draft.key}
                onChange={(event) => {
                  setDraft({ ...draft, key: event.target.value });
                }}
              />
            </Field>
          )}
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
