import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { SongsTitle } from "@/components/songs/songs-skeletons";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseSongsView } from "@/lib/songs-view";
import type { SongsView } from "@/lib/songs-view";

/** The page's views, and what the open view can do. */
export const SongsHeader = ({
  view,
  children,
}: {
  view: SongsView;
  children?: ReactNode;
}) => {
  const navigate = useNavigate({ from: "/songs/" });
  return (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <SongsTitle />
      {/* Large text can make the three wider than a phone. */}
      <div className="no-scrollbar max-w-full overflow-x-auto overscroll-x-contain rounded-full max-md:w-full">
        <Tabs
          value={view}
          onValueChange={(value) => {
            const next = parseSongsView(String(value));
            void navigate({
              // The service type holds from one view to the next.
              search:
                next === "library" ? {} : ({ type }) => ({ view: next, type }),
              replace: true,
            });
          }}
        >
          <TabsList className="max-md:min-w-full">
            <TabsTrigger value="library">Library</TabsTrigger>
            <TabsTrigger value="sets">Recent sets</TabsTrigger>
            <TabsTrigger value="rotation">Rotation</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {children}
    </header>
  );
};
