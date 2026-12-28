import {
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import {
  Camera,
  Coffee,
  Drum,
  Guitar,
  HandPrayer,
  Live,
  MicVocal,
  MusicNote,
  PianoKeys,
  Speaker,
} from "@pcobooster/ui/icons";
import type { Icon } from "@pcobooster/ui/icons";
import { useEffect, useEffectEvent } from "react";
import type { CSSProperties, ReactNode, RefObject } from "react";

import { DemoButton } from "../ui/demo-control";
import { initials } from "./demo-model";
import type { DemoPerson, PositionIcon } from "./fixtures";

import styles from "./product-demo.module.css";

const POSITION_ICONS: Record<PositionIcon, Icon> = {
  keys: PianoKeys,
  guitar: Guitar,
  bass: Guitar,
  drum: Drum,
  mic: MicVocal,
  sound: Speaker,
  lyrics: MusicNote,
  camera: Camera,
  livestream: Live,
  coffee: Coffee,
  greeter: HandPrayer,
};

export const DemoIcon = ({
  icon: Glyph,
  className = styles.icon,
}: {
  icon: Icon;
  className?: string;
}) => <Glyph className={className} />;

export const PositionGlyph = ({ icon }: { icon: PositionIcon }) => (
  <DemoIcon icon={POSITION_ICONS[icon]} className={styles["position-icon"]} />
);

/** A page's name, which phones already show in their header. */
export const PageTitle = ({ title }: { title: string }) => (
  <h2 className={styles["page-title"]}>{title}</h2>
);

export type Tone = "confirmed" | "pending" | "declined";

export const StatusDot = ({ tone, label }: { tone: Tone; label?: string }) => (
  <span
    className={styles.dot}
    data-tone={tone}
    role={label === undefined ? undefined : "img"}
    aria-label={label}
    aria-hidden={label === undefined ? true : undefined}
  />
);

export const Avatar = ({
  person,
  alsoScheduled = false,
  muted = false,
}: {
  person: DemoPerson;
  /** Scheduled for another position on the same plan. */
  alsoScheduled?: boolean;
  muted?: boolean;
}) => (
  <span
    className={styles.avatar}
    data-also-scheduled={alsoScheduled ? "" : undefined}
    data-muted={muted ? "" : undefined}
    aria-hidden
  >
    {initials(person)}
  </span>
);

/** An avatar with a corner dot for this assignment's status. */
export const AvatarStatus = ({
  person,
  status,
  alsoScheduled = false,
  muted = false,
}: {
  person: DemoPerson;
  status?: Tone;
  alsoScheduled?: boolean;
  muted?: boolean;
}) => (
  <span className={styles["avatar-status"]}>
    <Avatar person={person} alsoScheduled={alsoScheduled} muted={muted} />
    {status === undefined ? null : <StatusDot tone={status} />}
  </span>
);

export const TirednessMeter = ({
  tiredness,
  reasons,
}: {
  tiredness: number;
  reasons: readonly string[];
}) => {
  const level = tirednessLevel(tiredness);
  const label = TIREDNESS_LABELS[level];
  const barStyle: CSSProperties & { "--tiredness": string } = {
    "--tiredness": `${tiredness}%`,
  };
  return (
    <DemoButton
      variant="hover-trigger"
      aria-label={`Tiredness ${tiredness}, ${label}. ${reasons.join(". ")}`}
    >
      <span className={styles.tiredness} data-level={level}>
        <span className={styles["tiredness-value"]}>
          {tiredness}
          <small>{label}</small>
        </span>
        <span className={styles["tiredness-track"]}>
          <span className={styles["tiredness-bar"]} style={barStyle} />
        </span>
        <span className={styles["hover-card"]} aria-hidden>
          <span className={styles["hover-card-head"]}>
            <strong>{label}</strong>
            <span>{tiredness} of 100</span>
          </span>
          {reasons.map((reason) => (
            <span key={reason}>{reason}</span>
          ))}
        </span>
      </span>
    </DemoButton>
  );
};

/** Closes a floating panel on outside press or Escape. */
export const useDismiss = (
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void
) => {
  const dismiss = useEffectEvent((target: EventTarget | null) => {
    const isInside = target instanceof Node && ref.current?.contains(target);
    if (open && isInside !== true) {
      onClose();
    }
  });

  useEffect(() => {
    const handlePointer = (event: PointerEvent) => {
      dismiss(event.target);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismiss(null);
      }
    };
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);
};

export const Panel = ({
  children,
  label,
  align = "start",
  size = "menu",
}: {
  children: ReactNode;
  label: string;
  align?: "start" | "end";
  size?: "menu" | "wide";
}) => (
  <dialog
    open
    className={styles.panel}
    data-align={align}
    data-size={size}
    aria-label={label}
  >
    {children}
  </dialog>
);
