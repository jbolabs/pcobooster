/** "In Bb" beside a file named for another key than the one the song is planned in. */
export const FileKeyNote = ({ otherKey }: { otherKey: string | undefined }) =>
  otherKey === undefined ? null : (
    <span className="text-muted-foreground ml-auto shrink-0 pl-2 text-xs font-normal">
      In {otherKey}
    </span>
  );
