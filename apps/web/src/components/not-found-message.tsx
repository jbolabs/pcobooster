import type { ReactNode } from "react";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

/** Something a link points at that can't be shown, and one way on from here. */
export const NotFoundMessage = ({
  title,
  description = "It may have been deleted, or your account can’t see it.",
  action,
}: {
  title: string;
  description?: string;
  action: ReactNode;
}) => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>
        <h1>{title}</h1>
      </EmptyTitle>
      <EmptyDescription>{description}</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>{action}</EmptyContent>
  </Empty>
);
