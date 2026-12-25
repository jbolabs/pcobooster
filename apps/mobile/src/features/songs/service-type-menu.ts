import type { ServiceType } from "@pcobooster/planning-center-models/types";
import type { NativeStackHeaderItem } from "expo-router";

interface ServiceTypeChoice {
  readonly serviceTypes: readonly Pick<ServiceType, "id" | "name">[];
  readonly serviceTypeId: string | null;
  readonly choose: (id: string) => void;
}

/** The header menu that switches service type, left out when there is only one. */
export const serviceTypeMenu = ({
  serviceTypes,
  serviceTypeId,
  choose,
}: ServiceTypeChoice): NativeStackHeaderItem[] =>
  serviceTypes.length > 1
    ? [
        {
          type: "menu",
          label: "Service type",
          accessibilityLabel: "Choose the service type",
          icon: { type: "sfSymbol", name: "line.3.horizontal.decrease" },
          menu: {
            items: serviceTypes.map(({ id, name }) => ({
              type: "action" as const,
              label: name,
              state: id === serviceTypeId ? ("on" as const) : ("off" as const),
              onPress: () => {
                choose(id);
              },
            })),
          },
        },
      ]
    : [];
