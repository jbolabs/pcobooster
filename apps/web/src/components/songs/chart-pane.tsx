import type { ReactNode } from "react";

import { Panel, PanelHeader } from "@/components/ui/panel";

/**
 * A working surface with its tools in a row along its top, so a tool sits over what it changes
 * and neighbouring panes line up: the two sides of the chart editor, and Practice's setlist and
 * stage. Inside a `group/panes` marked `data-to-edge`, it runs off the bottom of the page like a list
 * does. Without tools it is the surface alone.
 */
export const ChartPane = ({
  label,
  tools,
  children,
}: {
  label?: string;
  tools?: ReactNode;
  children: ReactNode;
}) => (
  <Panel aria-label={label} variant="pane" className="@container/pane">
    {tools === undefined ? null : (
      <PanelHeader variant="tools">{tools}</PanelHeader>
    )}
    {children}
  </Panel>
);
