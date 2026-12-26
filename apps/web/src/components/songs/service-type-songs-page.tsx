import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { LoadErrorPage } from "@/components/load-error";
import { PageShell } from "@/components/page-shell";
import { SongsHeader } from "@/components/songs/songs-header";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { useServiceTypes } from "@/hooks/use-service-types";
import type { SongsView } from "@/lib/songs-view";

/** A Songs view about one service type at a time, with the picker for which one. */
export const ServiceTypeSongsPage = ({
  view,
  type,
  layout,
  skeleton,
  children,
}: {
  view: Exclude<SongsView, "library">;
  /** The service type asked for; the church's first one when it is missing or unknown. */
  type: string | undefined;
  layout?: "scroll" | "fill";
  skeleton: ReactNode;
  children: (serviceTypeId: string) => ReactNode;
}) => {
  const navigate = useNavigate({ from: "/songs/" });
  const {
    data: serviceTypes = [],
    error,
    isPending,
    isFetching,
    refetch,
  } = useServiceTypes();
  const serviceTypeId =
    serviceTypes.find(({ id }) => id === type)?.id ??
    serviceTypes[0]?.id ??
    null;

  return (
    <PageShell layout={layout}>
      <SongsHeader view={view}>
        {serviceTypes.length < 2 ? null : (
          <NativeSelect
            aria-label="Service type"
            className="min-w-36 self-start max-md:w-full"
            value={serviceTypeId ?? ""}
            onChange={(event) => {
              void navigate({
                search: { view, type: event.target.value },
                replace: true,
              });
            }}
          >
            {serviceTypes.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </SongsHeader>
      {isPending ? skeleton : null}
      {serviceTypeId === null && error !== null ? (
        <LoadErrorPage
          title="Couldn’t load sets"
          error={error}
          retrying={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : null}
      {serviceTypeId === null ? null : children(serviceTypeId)}
    </PageShell>
  );
};
