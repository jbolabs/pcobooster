import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";

/** Under a field whose text Planning Center refused: the text is still there to send again. */
export const NotSaved = ({
  text,
  onRetry,
}: {
  /** The refused text; nothing shows without one. */
  text: string | undefined;
  onRetry: (text: string) => void;
}) =>
  text === undefined ? null : (
    <div className="flex items-center gap-1">
      <FieldError>Not saved</FieldError>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        onClick={() => {
          onRetry(text);
        }}
      >
        Try again
      </Button>
    </div>
  );
