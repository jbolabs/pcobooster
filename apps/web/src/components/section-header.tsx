import type { ReactNode } from "react";

import { ShellStatus } from "@/components/shell-status";
import { SidebarChromeTrigger } from "@/components/sidebar-chrome-trigger";
import { cn } from "@/lib/utils";

/**
 * The top of a section: its name, then its views on the right. What finds or adds things goes in
 * a `Toolbar` under it, so every section is laid out the same way. Phones name the section in
 * their own header, so only the views show there.
 */
export const SectionHeader = ({
  title,
  views,
}: {
  title: string;
  views?: ReactNode;
}) => (
  <header
    className={cn(
      "flex shrink-0 items-center gap-2 md:min-h-9",
      views === undefined && "max-md:contents"
    )}
  >
    <div className="contents max-md:hidden">
      <SidebarChromeTrigger when="inset" />
    </div>
    <h1 className="text-xl font-semibold tracking-tight max-md:sr-only">
      {title}
    </h1>
    <div className="flex min-w-0 flex-1 items-center justify-end gap-2 max-md:hidden md:order-last md:flex-none">
      {views}
    </div>
    <div className="flex min-w-0 flex-1 justify-end gap-2 max-md:hidden">
      <ShellStatus />
    </div>
    {views === undefined ? null : (
      <div className="w-full min-w-0 md:hidden">{views}</div>
    )}
  </header>
);

/** Search first, then filters, then the one thing to add, in that order on every section. */
export const Toolbar = ({
  search,
  children,
  action,
}: {
  search?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) => (
  <div className="flex shrink-0 flex-wrap items-center gap-2">
    {search === undefined ? null : (
      <div className="min-w-0 max-md:flex-1 md:w-80">{search}</div>
    )}
    <div className="flex min-w-0 items-center gap-2 max-md:order-last max-md:w-full max-md:*:flex-1">
      {children}
    </div>
    {action === undefined ? null : (
      <div className="ml-auto flex shrink-0 items-center gap-2">{action}</div>
    )}
  </div>
);
