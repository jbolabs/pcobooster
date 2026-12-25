import { cn } from "@/lib/utils";

export const selectionPickerSectionTitleClass =
  "text-muted-foreground text-xs font-medium";

/** `segment` is a track of choices, like tabs; `list` is plain rows whose text lines up with the form. */
const shellLayoutClass = {
  segment:
    "bg-muted flex rounded-full p-1 max-[19rem]:flex-col max-[19rem]:rounded-3xl",
  list: "-mx-3 flex flex-col",
} as const;

const optionLayoutClass = {
  segment:
    "flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-1.5 py-1.5 text-sm font-medium pointer-coarse:min-h-10",
  row: "hover:bg-muted active:bg-muted flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left pointer-coarse:min-h-11",
} as const;

export const getSelectionPickerShellClassName = (
  layout: keyof typeof shellLayoutClass
): string => shellLayoutClass[layout];

export const getSelectionPickerOptionClassName = ({
  selected,
  layout,
  disabled,
}: {
  selected: boolean;
  layout: keyof typeof optionLayoutClass;
  disabled: boolean;
}): string =>
  cn(
    "focus-visible:ring-ring/50 outline-none focus-visible:ring-2",
    optionLayoutClass[layout],
    selected
      ? "text-foreground"
      : "text-muted-foreground hover:text-foreground",
    selected && layout === "segment" && "bg-background shadow-xs",
    disabled && "cursor-not-allowed opacity-60"
  );
