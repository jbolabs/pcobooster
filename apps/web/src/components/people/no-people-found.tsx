import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

/** A search with no matches. Within some teams, it offers to look through all of them. */
export const NoPeopleFound = ({
  onSearchAllTeams,
}: {
  /** Null when every team was searched. */
  onSearchAllTeams: (() => void) | null;
}) => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>
        {onSearchAllTeams === null
          ? "No people found"
          : "No people found on these teams"}
      </EmptyTitle>
    </EmptyHeader>
    {onSearchAllTeams === null ? null : (
      <EmptyContent>
        <Button type="button" variant="secondary" onClick={onSearchAllTeams}>
          Search all teams
        </Button>
      </EmptyContent>
    )}
  </Empty>
);
