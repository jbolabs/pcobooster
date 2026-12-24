import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { SongsTitle } from "@/components/songs/songs-skeletons";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseSongsView } from "@/lib/recent-sets";
import type { SongsView } from "@/lib/recent-sets";

/** The Songs title, its two views, and what the open view can do. */
export const SongsHeader = ({
  view,
  children,
}: {
  view: SongsView;
  children: ReactNode;
}) => {
  const navigate = useNavigate({ from: "/songs/" });
  return (
    <header className="flex items-center justify-between gap-3">
      <SongsTitle />
      <div className="flex items-center gap-2 max-md:w-full max-md:justify-between">
        <Tabs
          value={view}
          onValueChange={(value) => {
            const next = parseSongsView(String(value));
            void navigate({
              search: next === "library" ? {} : { view: next },
              replace: true,
            });
          }}
        >
          <TabsList className="h-8 max-md:h-10">
            <TabsTrigger value="library">Library</TabsTrigger>
            <TabsTrigger value="sets">Recent sets</TabsTrigger>
          </TabsList>
        </Tabs>
        {children}
      </div>
    </header>
  );
};
