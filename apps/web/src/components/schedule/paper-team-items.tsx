import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { PaperTeam } from "@/lib/schedule/weeks-paper";

/** Menu rows that choose every team, or one of them. */
export const PaperTeamItems = ({
  teams,
  onChoose,
}: {
  teams: readonly PaperTeam[];
  onChoose: (teams: readonly PaperTeam[]) => void;
}) => (
  <>
    {teams.length === 1 ? null : (
      <>
        <DropdownMenuItem
          onClick={() => {
            onChoose(teams);
          }}
        >
          All teams
        </DropdownMenuItem>
        <DropdownMenuSeparator />
      </>
    )}
    {teams.map((team) => (
      <DropdownMenuItem
        key={team.id}
        onClick={() => {
          onChoose([team]);
        }}
      >
        {team.name}
      </DropdownMenuItem>
    ))}
  </>
);
