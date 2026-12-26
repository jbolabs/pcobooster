import { ReplayMask } from "@/lib/replay-mask";

/** Under an open spot: how few people are left to take it. */
export const ScarceCoverLine = ({ cover }: { cover: string | null }) =>
  cover === null ? null : (
    <span className="text-status-scheduled truncate text-xs">
      <ReplayMask>{cover}</ReplayMask>
    </span>
  );
