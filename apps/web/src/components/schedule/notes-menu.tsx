import { ChevronDown } from "@pcobooster/ui/icons";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const ALL_NOTES = "";

/** Whose notes to show: every team's, or one's. */
export const NotesMenu = ({
  categories,
  category,
  onChoose,
  dark = false,
}: {
  categories: readonly string[];
  category: string | null;
  onChoose: (category: string | null) => void;
  /** On a screen that is dark whatever the theme; the list opens outside it. */
  dark?: boolean;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          variant={category === null ? "ghost" : "secondary"}
          size="sm"
          aria-label={
            category === null
              ? "Showing all notes. Show one team’s"
              : `Showing ${category} notes. Change`
          }
        />
      }
    >
      {category === null ? "All notes" : `${category} notes`}
      <ChevronDown data-icon="inline-end" />
    </DropdownMenuTrigger>
    <DropdownMenuContent
      align="end"
      className={cn("max-h-96 w-48", dark && "dark")}
    >
      <DropdownMenuRadioGroup
        value={category ?? ALL_NOTES}
        onValueChange={(value: string) => {
          onChoose(value === ALL_NOTES ? null : value);
        }}
      >
        <DropdownMenuRadioItem closeOnClick value={ALL_NOTES}>
          All notes
        </DropdownMenuRadioItem>
        {categories.map((name) => (
          <DropdownMenuRadioItem key={name} closeOnClick value={name}>
            {name}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
);
