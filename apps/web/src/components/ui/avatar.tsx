import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import { REPLAY_BLOCK_ATTRIBUTE } from "@pcobooster/analytics/replay-markers";
import { cn } from "cn";
import * as React from "react";

const Avatar = ({
  className,
  size = "default",
  ...props
}: AvatarPrimitive.Root.Props & {
  size?: "default" | "sm" | "lg";
}) => (
  <AvatarPrimitive.Root
    data-slot="avatar"
    data-size={size}
    {...{ [REPLAY_BLOCK_ATTRIBUTE]: "" }}
    className={cn(
      "group/avatar after:border-border relative flex size-8 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:mix-blend-darken data-[size=lg]:size-10 data-[size=sm]:size-6 dark:after:mix-blend-lighten",
      className
    )}
    {...props}
  />
);

const AvatarImage = ({ className, ...props }: AvatarPrimitive.Image.Props) => (
  <AvatarPrimitive.Image
    data-slot="avatar-image"
    className={cn(
      "aspect-square size-full rounded-full object-cover",
      className
    )}
    {...props}
  />
);

const AvatarFallback = ({
  className,
  ...props
}: AvatarPrimitive.Fallback.Props) => (
  <AvatarPrimitive.Fallback
    data-slot="avatar-fallback"
    // Initials stand in for the photo; the name beside them is what gets read.
    aria-hidden
    className={cn(
      "bg-muted text-muted-foreground flex size-full items-center justify-center overflow-hidden rounded-full text-sm whitespace-nowrap group-data-[size=sm]/avatar:text-[0.6875rem]",
      className
    )}
    {...props}
  />
);

const AvatarBadge = ({ className, ...props }: React.ComponentProps<"span">) => (
  <span
    data-slot="avatar-badge"
    className={cn(
      "bg-primary text-primary-foreground ring-background absolute right-0 bottom-0 z-10 inline-flex items-center justify-center rounded-full bg-blend-color ring-2 select-none",
      "group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden",
      "group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2",
      "group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
      className
    )}
    {...props}
  />
);

const AvatarGroup = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    data-slot="avatar-group"
    className={cn(
      "group/avatar-group *:data-[slot=avatar]:ring-background flex -space-x-2 *:data-[slot=avatar]:ring-2",
      className
    )}
    {...props}
  />
);

const AvatarGroupCount = ({
  className,
  ...props
}: React.ComponentProps<"div">) => (
  <div
    data-slot="avatar-group-count"
    className={cn(
      "bg-muted text-muted-foreground ring-background relative flex size-8 shrink-0 items-center justify-center rounded-full text-sm ring-2 group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3",
      className
    )}
    {...props}
  />
);

/** Wraps an avatar that opens details, such as a popover trigger. */
const AvatarButton = ({
  className,
  ...props
}: React.ComponentProps<"button">) => (
  <button
    data-slot="avatar-button"
    type="button"
    className={cn(
      "focus-visible:ring-ring relative inline-flex shrink-0 cursor-pointer overflow-visible rounded-full border-0 bg-transparent p-0 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
      className
    )}
    {...props}
  />
);

export {
  Avatar,
  AvatarButton,
  AvatarImage,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarBadge,
};
