import { useEffect, useRef, useState } from "react";
import type { ReactNode, Ref } from "react";

import { buttonVariants } from "@/components/ui/button-variants";
import { keepFocusNearby } from "@/lib/keep-focus-nearby";
import { cn } from "@/lib/utils";

/**
 * The one centered column every product page sits in. It spans the whole inset and centers
 * its content with `--page-gutter` padding (set by the app shell), so the column's scroll box,
 * and its scrollbar, reach the inset edge. Pages never pick their own width:
 * `lint/page-width.test.ts` rejects `mx-auto` with a `max-w-*` container width anywhere else.
 */
const pageColumnClassName = "w-full px-(--page-gutter)";

const PAGE_CONTENT_ID = "page-content";

/** The first Tab stop: past the sidebar, straight to the page. Hidden until focused. */
export const SkipToPage = () => (
  <a
    href={`#${PAGE_CONTENT_ID}`}
    className={cn(
      buttonVariants({ size: "sm" }),
      "fixed top-2 left-2 z-50 transition-none not-focus-visible:sr-only"
    )}
    onClick={(event) => {
      // The hash would land in the URL and fight the router's scroll restoration.
      event.preventDefault();
      document.querySelector<HTMLElement>(`#${PAGE_CONTENT_ID}`)?.focus();
    }}
  >
    Skip to content
  </a>
);

/** Keeps keyboard and screen reader users where they were when a control goes away. */
export const FocusKeeper = (): null => {
  useEffect(() => keepFocusNearby(document, PAGE_CONTENT_ID), []);
  return null;
};

type PageLayout = "scroll" | "fill" | "center";

const pageLayoutClassName: Record<PageLayout, string> = {
  // The column scrolls on desktop; phones scroll the window. Its sections keep their height,
  // since a short window would otherwise squeeze a panel and clip its last rows.
  scroll: "*:shrink-0 md:overflow-y-auto md:overscroll-contain md:pb-4",
  // Fixed chrome at the top; the page scrolls inside one or more `PageScrollArea`s, which run
  // to the inset's bottom edge. Anything pinned beside them brings its own bottom space.
  fill: "",
  // Empty, error, and not-found states.
  center: "items-center justify-center text-center",
};

/**
 * Layout for everything rendered in the sidebar inset: a full-height `main` holding one
 * centered column. It takes no width or class overrides so every page renders at the same
 * width; `lint/page-shell.test.ts` rejects any other `main` in the product.
 */
export const PageShell = ({
  children,
  label,
  busy = false,
  layout = "scroll",
}: {
  children: ReactNode;
  /** Accessible name for the landmark, used by loading fallbacks. */
  label?: string;
  busy?: boolean;
  layout?: PageLayout;
}) => (
  <main
    id={PAGE_CONTENT_ID}
    tabIndex={-1}
    className="bg-background flex flex-1 flex-col outline-none md:h-full md:min-h-0 md:overflow-hidden"
    aria-busy={busy || undefined}
    aria-label={label}
  >
    <div
      className={cn(
        pageColumnClassName,
        "pb-safe-4 flex flex-1 flex-col gap-3 pt-1 md:min-h-0 md:pt-4 md:pb-0",
        pageLayoutClassName[layout]
      )}
    >
      {children}
    </div>
  </main>
);

/**
 * A scrolling region inside a `layout="fill"` page. It stretches out to the inset edges so
 * its scrollbar sits there, and pads its content back into the page column. The space below
 * the last row is inside the scroller, so rows run to the bottom edge. Desktop scrolls here; phones scroll the window, so sticky headers inside still stick to the phone screen.
 */
export const PageScrollArea = ({
  children,
  axis = "y",
  besidePane = false,
  contained = false,
  ref,
}: {
  children: ReactNode;
  /** `both` also scrolls sideways from `md` up, for boards wider than the page. */
  axis?: "y" | "both";
  /** Sits right of a side pane on wide screens, so it reaches only the right edge there. */
  besidePane?: boolean;
  /** Keeps a nested split pane inside its column instead of extending to the shell edges. */
  contained?: boolean;
  ref?: Ref<HTMLDivElement>;
}) => (
  <div
    ref={ref}
    data-page-scroll
    className={cn(
      "flex flex-col md:min-h-0 md:flex-1 md:overscroll-contain",
      !contained && "-mx-(--page-gutter)",
      axis === "both" ? "md:overflow-auto" : "md:overflow-y-auto",
      besidePane && "lg:ml-0"
    )}
  >
    <div
      className={cn(
        "md:pb-4",
        !contained && "px-(--page-gutter)",
        // Phones stack boards into one column, so only wider screens size to the content.
        axis === "both"
          ? "w-full min-w-0 md:w-fit md:min-w-full"
          : "w-full min-w-0",
        besidePane && "lg:pl-0"
      )}
    >
      {children}
    </div>
  </div>
);

/**
 * Content in a `PageScrollArea` that is wider than a phone, such as a grid: it scrolls sideways
 * on its own there and runs to the screen's right edge. It is `relative` so screen-reader text
 * inside stays inside instead of widening the page.
 *
 * A table's own headings can't stick to a phone's screen from inside a sideways scroller, so
 * `headings` stands in for them once they have scrolled away, moving sideways with the grid.
 * Headings marked `snap-start` are where a sideways swipe comes to rest.
 */
export const PhoneSideScroll = ({
  headings,
  children,
}: {
  /** As wide as the grid's own headings. Screen readers skip it. */
  headings: ReactNode;
  children: ReactNode;
}) => {
  const pinnedRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const strip = pinnedRef.current;
    const grid = gridRef.current;
    const follow = () => {
      if (strip === null || grid === null) {
        return;
      }
      strip.scrollLeft = grid.scrollLeft;
      const own = grid.querySelector("thead")?.getBoundingClientRect();
      const { top, bottom } = strip.getBoundingClientRect();
      // Gone again before the grid is, so it never covers what follows.
      setPinned(
        own !== undefined &&
          own.bottom <= top &&
          grid.getBoundingClientRect().bottom > bottom
      );
    };
    follow();
    window.addEventListener("scroll", follow, { passive: true });
    grid?.addEventListener("scroll", follow, { passive: true });
    return () => {
      window.removeEventListener("scroll", follow);
      grid?.removeEventListener("scroll", follow);
    };
  }, []);

  return (
    <>
      <div className="pointer-events-none sticky top-[calc(env(safe-area-inset-top)+3.5rem)] z-20 -mr-(--page-gutter) h-0 md:hidden">
        <div
          ref={pinnedRef}
          aria-hidden
          className={cn("overflow-hidden", !pinned && "invisible")}
        >
          <div className="bg-card border-border/60 mr-(--page-gutter) w-fit border-x border-b">
            {headings}
          </div>
        </div>
      </div>
      <div
        ref={gridRef}
        data-side-scroll
        className="relative pt-1 max-md:-mr-(--page-gutter) max-md:snap-x max-md:overflow-x-auto max-md:overscroll-x-contain max-md:pr-(--page-gutter)"
      >
        {children}
      </div>
    </>
  );
};
