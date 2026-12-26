import { failureMessage } from "@pcobooster/client/product-client";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, UserPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { CommandRetry } from "@/components/command-retry";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Item } from "@/components/ui/item";
import { LoadingBar } from "@/components/ui/loading-bar";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { usePeopleSearch } from "@/hooks/use-people-search";
import type { PeopleSearchResult } from "@/hooks/use-people-search";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import type { LoadFailure } from "@/lib/load-failure";
import { ReplayMask } from "@/lib/replay-mask";
import { addWithUndo } from "@/lib/schedule/add-with-undo";
import { offerPosition } from "@/lib/schedule/offer-position";
import type { AssignPersonInput } from "@/lib/schedule/plan-person-writes";

type SomeoneElseSlot = AssignPersonInput["slot"] & {
  readonly teamName: string;
  readonly positionName: string;
};

interface SomeoneElseRowProps {
  /** A name nobody on the position has, which the search opens with. */
  missingName: string;
  /** Null until a position is picked. */
  slot: SomeoneElseSlot | null;
  /** Who is in the position already; null when that isn’t known, or it has no list. */
  memberIds: ReadonlySet<string> | null;
}

const PEOPLE_SEARCH_DEBOUNCE_MS = 150;

const SomeoneElseResultRow = ({
  person,
  onChoose,
}: {
  person: PeopleSearchResult;
  onChoose: ((person: PeopleSearchResult) => void) | null;
}) => (
  <CommandItem
    value={person.id}
    onSelect={() => {
      onChoose?.(person);
    }}
    disabled={onChoose === null}
  >
    <Avatar className="size-8 shrink-0">
      <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
      <AvatarFallback>{getInitials(person.fullName)}</AvatarFallback>
    </Avatar>
    <p className="min-w-0 flex-1 truncate text-sm font-medium">
      <ReplayMask>{person.fullName}</ReplayMask>
    </p>
    <CalendarPlus className="size-3.5 opacity-70" aria-hidden />
  </CommandItem>
);

const SomeoneElseSearchContent = ({
  inputRef,
  query,
  onQueryChange,
  showPrompt,
  showLoading,
  showRefreshing,
  error,
  failure,
  results,
  onChoose,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (query: string) => void;
  showPrompt: boolean;
  showLoading: boolean;
  showRefreshing: boolean;
  error: Error | null;
  failure: LoadFailure | null;
  results: PeopleSearchResult[];
  onChoose: ((person: PeopleSearchResult) => void) | null;
}) => {
  let searchContent: React.ReactNode;
  if (showPrompt) {
    searchContent = (
      <p className="text-muted-foreground px-3 py-2.5 text-sm">
        Type at least 2 characters.
      </p>
    );
  } else if (showLoading) {
    searchContent = (
      <div
        className="flex flex-col p-1"
        aria-busy
        aria-label="Searching people"
      >
        {["8rem", "6rem", "9rem"].map((width) => (
          <div key={width} className="flex items-center gap-2.5 px-2 py-1.5">
            <Skeleton variant="round" className="size-6 shrink-0" />
            <Skeleton variant="text" className="h-3.5" width={width} />
          </div>
        ))}
      </div>
    );
  } else if (failure !== null) {
    searchContent = (
      <CommandRetry
        value="try-again"
        label="Couldn’t search people"
        failure={failure}
      />
    );
  } else if (error !== null) {
    searchContent = (
      <p className="text-muted-foreground px-3 py-2.5 text-sm">
        {failureMessage(error, "You can’t search people.")}
      </p>
    );
  } else if (results.length === 0) {
    searchContent = <CommandEmpty>No people found.</CommandEmpty>;
  } else {
    searchContent = (
      <CommandGroup>
        {results.map((person) => (
          <SomeoneElseResultRow
            key={person.id}
            person={person}
            onChoose={onChoose}
          />
        ))}
      </CommandGroup>
    );
  }

  return (
    <Command shouldFilter={false}>
      <CommandInput
        ref={inputRef}
        value={query}
        onValueChange={onQueryChange}
        placeholder="Search people"
      />
      <LoadingBar active={showRefreshing} className="-mt-0.5" />
      <CommandList>{searchContent}</CommandList>
    </Command>
  );
};

export const SomeoneElseRow = ({
  missingName,
  slot,
  memberIds,
}: SomeoneElseRowProps) => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, PEOPLE_SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timeout);
    };
  }, [query]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  const search = usePeopleSearch(debouncedQuery);
  const searchResults = search.data ?? [];
  const normalizedQuery = query.trim();
  const normalizedDebouncedQuery = debouncedQuery.trim();
  const searchHasQuery = normalizedQuery.length >= 2;
  const searchInputPending =
    searchHasQuery && normalizedDebouncedQuery !== normalizedQuery;
  const showInitialSearchLoading =
    searchHasQuery &&
    (searchInputPending || (isWaiting(search) && searchResults.length === 0));
  const showSearchRefreshing =
    searchHasQuery &&
    !searchInputPending &&
    search.isFetching &&
    searchResults.length > 0;

  const closeSearch = () => {
    setOpen(false);
    setQuery("");
    setDebouncedQuery("");
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && missingName !== "") {
      setQuery(missingName);
      setDebouncedQuery(missingName);
    }
    setOpen(nextOpen);
  };

  const handleChoose = (person: PeopleSearchResult) => {
    if (slot === null) {
      return;
    }
    closeSearch();
    const schedule = async () => {
      const added = await addWithUndo(
        queryClient,
        { slot, person, oneOff: true },
        false
      );
      if (added && memberIds !== null && !memberIds.has(person.id)) {
        offerPosition(queryClient, { person, position: slot });
      }
    };
    void schedule();
  };

  return (
    <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
      <ResponsivePopoverTrigger
        render={
          <Item
            size="sm"
            render={
              <button
                type="button"
                aria-label={
                  missingName === "" ? "Schedule someone else" : undefined
                }
              />
            }
          />
        }
      >
        <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full">
          <UserPlus className="size-4" aria-hidden />
        </span>
        <span className="text-foreground min-w-0 flex-1 truncate text-sm font-medium">
          {missingName === "" ? (
            "Someone else…"
          ) : (
            <>
              Search everyone for “<ReplayMask>{missingName}</ReplayMask>”
            </>
          )}
        </span>
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title="Schedule someone else"
        align="start"
        side="bottom"
        sideOffset={8}
        className="w-[min(24rem,calc(100vw-2rem))]"
      >
        <SomeoneElseSearchContent
          inputRef={inputRef}
          query={query}
          onQueryChange={setQuery}
          showPrompt={!searchHasQuery}
          showLoading={showInitialSearchLoading}
          showRefreshing={showSearchRefreshing}
          error={search.error}
          failure={loadFailureOf([search])}
          results={searchResults}
          onChoose={slot === null ? null : handleChoose}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
