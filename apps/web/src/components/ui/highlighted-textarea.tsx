import { cn } from "cn";
import * as React from "react";

type HighlightedTextareaProps = Omit<
  React.ComponentProps<"textarea">,
  "value" | "children"
> & {
  value: string;
  /** Colored copy of `value`. It must keep every character so the layers stay aligned. */
  highlight: React.ReactNode;
  /** Wraps long lines. Without it they scroll sideways, so a chord line stays over its lyrics. */
  wraps?: boolean;
};

/**
 * Metrics both layers share; any difference drifts the highlight off the caret. Both inherit
 * the font family from the surrounding element, so callers pick the face.
 * Kerning and ligatures are off because the colored copy is split into spans, where a pair
 * across two spans would set differently. Both keep a scrollbar gutter so the textarea's
 * scrollbars cannot shift only one of them. Touch screens get 16px text, below which iOS
 * zooms the page when the text box takes focus.
 */
const LAYER_CLASS =
  "absolute inset-0 m-0 size-full border-0 px-4 py-3 [font-family:inherit] text-base leading-6 tracking-normal [font-kerning:none] [font-variant-ligatures:none] [scrollbar-gutter:stable] [tab-size:4] md:pointer-fine:text-[15px]";

/** A trailing newline needs a character after it to take up a line. */
const TRAILING_LINE_FILLER = "\u200B";

/**
 * A plain-text editor with syntax coloring: a transparent textarea over a highlighted
 * copy of its text. The textarea keeps native editing, undo, and selection. It draws no
 * surface of its own: the pane it sits in does, and an inset ring marks focus.
 */
const HighlightedTextarea = ({
  className,
  value,
  highlight,
  wraps = false,
  onScroll,
  ref,
  ...props
}: HighlightedTextareaProps) => {
  const layerClass = cn(
    LAYER_CLASS,
    wraps ? "wrap-break-word whitespace-pre-wrap" : "whitespace-pre"
  );
  const highlightRef = React.useRef<HTMLDivElement>(null);

  const syncScroll = (event: React.UIEvent<HTMLTextAreaElement>) => {
    const layer = highlightRef.current;
    if (layer !== null) {
      layer.scrollTop = event.currentTarget.scrollTop;
      layer.scrollLeft = event.currentTarget.scrollLeft;
    }
    onScroll?.(event);
  };

  return (
    <div
      data-slot="highlighted-textarea"
      className={cn(
        "focus-within:ring-ring/30 relative min-h-0 overflow-hidden focus-within:ring-2 focus-within:ring-inset",
        className
      )}
    >
      <div
        ref={highlightRef}
        aria-hidden
        className={cn(layerClass, "text-foreground overflow-hidden")}
      >
        {highlight}
        {TRAILING_LINE_FILLER}
      </div>
      <textarea
        ref={ref}
        data-slot="highlighted-textarea-input"
        value={value}
        spellCheck={false}
        wrap={wraps ? "soft" : "off"}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        onScroll={syncScroll}
        className={cn(
          layerClass,
          "caret-foreground selection:bg-primary/25 placeholder:text-muted-foreground resize-none overflow-auto overscroll-contain bg-transparent text-transparent outline-none"
        )}
        {...props}
      />
    </div>
  );
};

export { HighlightedTextarea };
