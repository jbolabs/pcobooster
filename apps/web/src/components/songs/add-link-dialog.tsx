import {
  MAX_FILE_NAME_LENGTH,
  MAX_LINK_LENGTH,
} from "@pcobooster/contracts/http/songs";
import { parseSongLink } from "@pcobooster/planning-center-models/song-detail";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import type { FileTarget } from "@/hooks/use-edit-song-files";

const linkProblem = (typed: string): string | null => {
  const link = parseSongLink(typed);
  if (link === null) {
    return "This isn’t a web address.";
  }
  return link.url.length > MAX_LINK_LENGTH
    ? `Links can be up to ${MAX_LINK_LENGTH} characters.`
    : null;
};

const EMPTY = { address: "", name: "", target: "0" };

/** Adds a video, recording or file that is already online. */
export const AddLinkDialog = ({
  open,
  onOpenChange,
  targets,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targets: readonly FileTarget[];
  onAdd: (url: string, name: string, keyId: string | null) => void;
}) => {
  const id = useId();
  const [draft, setDraft] = useState(EMPTY);
  const [checked, setChecked] = useState(false);
  const link = parseSongLink(draft.address);
  const problem = checked ? linkProblem(draft.address) : null;
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent desktopClassName="max-w-md">
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setChecked(true);
            if (link === null || linkProblem(draft.address) !== null) {
              return;
            }
            const name = draft.name.trim();
            onAdd(
              link.url,
              name === "" ? link.name : name,
              targets[Number(draft.target)]?.keyId ?? null
            );
            onOpenChange(false);
            setDraft(EMPTY);
            setChecked(false);
          }}
        >
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Add a link</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>
          <div className="flex flex-col gap-4 max-md:px-4">
            <Field data-invalid={problem === null ? undefined : true}>
              <FieldLabel htmlFor={`${id}-address`}>Link</FieldLabel>
              <Input
                id={`${id}-address`}
                type="url"
                autoFocus
                autoComplete="off"
                enterKeyHint="done"
                placeholder="https://"
                aria-invalid={problem === null ? undefined : true}
                value={draft.address}
                onChange={(event) => {
                  setDraft({ ...draft, address: event.target.value });
                  setChecked(false);
                }}
              />
              {problem === null ? null : <FieldError>{problem}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
              <Input
                id={`${id}-name`}
                autoComplete="off"
                enterKeyHint="done"
                maxLength={MAX_FILE_NAME_LENGTH}
                placeholder={link?.name}
                value={draft.name}
                onChange={(event) => {
                  setDraft({ ...draft, name: event.target.value });
                }}
              />
            </Field>
            {targets.length < 2 ? null : (
              <Field>
                <FieldLabel htmlFor={`${id}-target`}>For</FieldLabel>
                <NativeSelect
                  id={`${id}-target`}
                  className="w-full"
                  value={draft.target}
                  onChange={(event) => {
                    setDraft({ ...draft, target: event.target.value });
                  }}
                >
                  {targets.map(({ label }, index) => (
                    <NativeSelectOption key={label} value={`${index}`}>
                      {label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            )}
          </div>
          <ResponsiveDialogFooter>
            <Button type="submit" disabled={draft.address.trim() === ""}>
              Add
            </Button>
          </ResponsiveDialogFooter>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
