import type { SavedSetControls } from "../../practice/use-saved-set";
import { PlanToolbar } from "../plan-toolbar";

/** Save, then Update when the set changed, and Remove once it is on the device. */
const savedSetItems = ({ state, progress, save, remove }: SavedSetControls) => [
  ...(state === "saved"
    ? []
    : [
        {
          type: "action" as const,
          label: state === "none" ? "Save for Offline" : "Update Offline Copy",
          disabled: progress !== null,
          onPress: save,
        },
      ]),
  ...(state === "none"
    ? []
    : [
        {
          type: "action" as const,
          label: "Remove Offline Copy",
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
  toolbar: Parameters<typeof PlanToolbar>[0];
  /** Reorder needs edit access and at least two items. */
  canReorder: boolean;
  reordering: boolean;
  onReorder: () => void;
  canAdd: boolean;
  onAdd: (kind: "song" | "item" | "header") => void;
  /** Null when the plan has no songs to save, or Practice is off. */
  savedSet: SavedSetControls | null;
}) => {
  const { onOpenPlanningCenter } = toolbar;
  return (
    <PlanToolbar
      {...toolbar}
      rightItems={() => [
        ...(canAdd
          ? [
              {
                type: "menu" as const,
                label: "Add",
                accessibilityLabel: "Add to order",
                menu: {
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
                      label: "Section",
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
            items: [
              ...(savedSet === null ? [] : savedSetItems(savedSet)),
              ...(canReorder
                ? [
                    {
                      type: "action" as const,
                      label: reordering ? "Done Reordering" : "Reorder",
                      onPress: () => {
                        onReorder();
                      },
                    },
                  ]
                : []),
              ...(onOpenPlanningCenter === undefined
                ? []
                : [
                    {
                      type: "action" as const,
                      label: "Open in Planning Center",
                      onPress: onOpenPlanningCenter,
                    },
                  ]),
            ],
          },
        },
      ]}
    />
  );
};
