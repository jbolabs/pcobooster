import type { SavedSetControls } from "../../practice/use-saved-set";
import { planMenuItems } from "../plan-menu-items";
import { PlanToolbar } from "../plan-toolbar";

/** Save, then Update when the set changed, and Remove once it is on the device. */
const savedSetItems = ({ state, progress, save, remove }: SavedSetControls) => [
  ...(state === "saved"
    ? []
    : [
        {
          type: "action" as const,
          label: state === "none" ? "Save for offline" : "Update offline copy",
          disabled: progress !== null,
          onPress: save,
        },
      ]),
  ...(state === "none"
    ? []
    : [
        {
          type: "action" as const,
          label: "Remove offline copy",
          disabled: progress !== null,
          onPress: remove,
        },
      ]),
];

export const RunSheetToolbar = ({
  toolbar,
  canReorder,
  reordering,
  onReorder,
  canAdd,
  onAdd,
  savedSet,
}: {
  /** Null while another tab has the header. */
  toolbar: Parameters<typeof PlanToolbar>[0] | null;
  /** Reorder needs edit access and at least two items. */
  canReorder: boolean;
  reordering: boolean;
  onReorder: () => void;
  canAdd: boolean;
  onAdd: (kind: "song" | "item" | "header") => void;
  /** Null when the plan has no songs to save, or Practice is off. */
  savedSet: SavedSetControls | null;
}) =>
  toolbar === null ? null : (
    <PlanToolbar
      {...toolbar}
      rightItems={() => [
        ...(canAdd
          ? [
              {
                type: "menu" as const,
                label: "Add",
                accessibilityLabel: "Add to order",
                icon: { type: "sfSymbol" as const, name: "plus" as const },
                menu: {
                  // An action isn't a choice: a single-choice menu ticks the last one used.
                  multiselectable: true,
                  items: [
                    {
                      type: "action" as const,
                      label: "Song",
                      onPress: () => {
                        onAdd("song");
                      },
                    },
                    {
                      type: "action" as const,
                      label: "Item",
                      onPress: () => {
                        onAdd("item");
                      },
                    },
                    {
                      type: "action" as const,
                      label: "Header",
                      onPress: () => {
                        onAdd("header");
                      },
                    },
                  ],
                },
              },
            ]
          : []),
        {
          type: "menu",
          label: "More",
          icon: { type: "sfSymbol", name: "ellipsis" },
          width: 37,
          sharesBackground: true,
          menu: {
            // An action isn't a choice: a single-choice menu ticks the last one used.
            multiselectable: true,
            items: [
              ...(savedSet === null ? [] : savedSetItems(savedSet)),
              ...(canReorder
                ? [
                    {
                      type: "action" as const,
                      label: reordering ? "Done reordering" : "Reorder",
                      onPress: () => {
                        onReorder();
                      },
                    },
                  ]
                : []),
              ...planMenuItems(toolbar),
            ],
          },
        },
      ]}
    />
  );
