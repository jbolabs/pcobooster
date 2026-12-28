import { failureMessage } from "@pcobooster/client/product-client";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import { Check } from "@pcobooster/ui/icons";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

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
import { LoadingBar } from "@/components/ui/loading-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { usePeopleSearch } from "@/hooks/use-people-search";
import type { PeopleSearchResult } from "@/hooks/use-people-search";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import { ReplayMask } from "@/lib/replay-mask";

const PEOPLE_SEARCH_DEBOUNCE_MS = 150;

interface PeopleSearchPickerProps {
  /** What the search opens with. */
  initialQuery?: string;
  /** What picking someone does. */
  icon: ReactNode;
  /** Who is in already: shown with a check, and not offered again. */
  takenIds?: ReadonlySet<string>;
  /** Null while nobody can be picked. */
  onChoose: ((person: PeopleSearchResult) => void) | null;
}

const PersonResult = ({
  person,
  taken,
  icon,
  onChoose,
}: Pick<PeopleSearchPickerProps, "icon" | "onChoose"> & {
  person: PeopleSearchResult;
  taken: boolean;
}) => (
  <CommandItem
    value={person.id}
    onSelect={() => {
      onChoose?.(person);
    }}
    disabled={taken || onChoose === null}
  >
    <Avatar className="size-8 shrink-0">
      <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
      <AvatarFallback>{getInitials(person.fullName)}</AvatarFallback>
    </Avatar>
    <p className="min-w-0 flex-1 truncate text-sm font-medium">
      <ReplayMask>{person.fullName}</ReplayMask>
    </p>
    {taken ? <Check aria-label="Already added" /> : icon}
  </CommandItem>
);

/** Finds anyone in Planning Center by name. Put it in a popover, which opens it afresh. */
export const PeopleSearchPicker = ({
  initialQuery = "",
  icon,
  takenIds,
  onChoose,
}: PeopleSearchPickerProps) => {
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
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
    inputRef.current?.focus();
  }, []);

  const search = usePeopleSearch(debouncedQuery);
  const failure = loadFailureOf([search]);
  const results = search.data ?? [];
  const hasQuery = query.trim().length >= 2;
  const pending = hasQuery && debouncedQuery.trim() !== query.trim();
  const loading =
    hasQuery && (pending || (isWaiting(search) && results.length === 0));
  const refreshing =
    hasQuery && !pending && search.isFetching && results.length > 0;

  let searchContent: ReactNode;
  if (!hasQuery) {
    searchContent = (
      <p className="text-muted-foreground px-3 py-2.5 text-sm">
        Type at least 2 characters.
      </p>
    );
  } else if (loading) {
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
  } else if (search.error !== null) {
    searchContent = (
      <p className="text-muted-foreground px-3 py-2.5 text-sm">
        {failureMessage(search.error, "You can’t search people.")}
      </p>
    );
  } else if (results.length === 0) {
    searchContent = <CommandEmpty>No people found.</CommandEmpty>;
  } else {
    searchContent = (
      <CommandGroup>
        {results.map((person) => (
          <PersonResult
            key={person.id}
            person={person}
            taken={takenIds?.has(person.id) === true}
            icon={icon}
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
        onValueChange={setQuery}
        placeholder="Search people"
      />
      <LoadingBar active={refreshing} className="-mt-0.5" />
      <CommandList>{searchContent}</CommandList>
    </Command>
  );
};
