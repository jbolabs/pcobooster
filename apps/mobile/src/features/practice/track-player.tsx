import { Host, Slider } from "@expo/ui/swift-ui";
import { accessibilityLabel } from "@expo/ui/swift-ui/modifiers";
import type { OtherKeys } from "@pcobooster/client/song-files";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import {
  formatPlaybackTime,
  PLAYBACK_RATES,
} from "@pcobooster/planning-center-models/practice";
import { useQuery } from "@tanstack/react-query";
import { useEvent } from "expo";
import { useVideoPlayer } from "expo-video";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useProductClient } from "../../app-shell/queries";
import { useReadVisibility } from "../../app-shell/visible-queries";
import { showActionSheet } from "../../components/action-sheet";
import { Glyph } from "../../components/glyph";
import { PillButton } from "../../components/pill-button";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { playHaptic } from "../../design/haptics";
import { Metrics, Spacing } from "../../design/metrics";
import { useAccessibilityTextSize } from "../../design/text-size";
import { planFileRead } from "../plan/files/reads";
import type { PlanIds } from "../plan/reads";
import { previewFiles } from "../songs/preview-files";
import { applyPlaybackPolicy } from "../songs/preview-lifecycle";
import {
  canPressLoop,
  loopLabel,
  loopPassage,
  NO_LOOP,
  pressLoop,
} from "./loop";
import type { LoopMark } from "./loop";
import {
  keepInLoop,
  loopAfterEnd,
  seekTrack,
  setTrackRate,
} from "./track-audio";
import { shownTrack } from "./tracks";

/** Often enough that a loop turns around on the beat. */
const TIME_UPDATE_SECONDS = 0.1;
const MAX_WIDTH = 720;

const styles = StyleSheet.create({
  bar: {
    alignSelf: "center",
    gap: Spacing.xs,
    maxWidth: MAX_WIDTH,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    width: "100%",
  },
  controls: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
  name: { alignItems: "center", flexDirection: "row", gap: Spacing.xs },
  title: { flexShrink: 1 },
  track: {
    flex: 1,
    justifyContent: "center",
    minHeight: Metrics.minimumTapTarget,
  },
  trackAbove: {
    justifyContent: "center",
    minHeight: Metrics.minimumTapTarget,
  },
});

const rateLabel = (rate: number): string => `${rate}×`;

/** Asks for one of `labels`; `onPick` gets its place. */
const pick = (
  title: string,
  labels: readonly string[],
  onPick: (index: number) => void
) => {
  showActionSheet(
    { title, options: [...labels, "Cancel"], cancelButtonIndex: labels.length },
    (index) => {
      if (index < labels.length) {
        onPick(index);
      }
    }
  );
};

/** The recording's link or saved copy, read when the person first presses play. */
const useTrackSource = (ids: PlanIds, track: PlanFile, wanted: boolean) => {
  const context = useProductClient();
  return useQuery({
    ...planFileRead(context, previewFiles, ids, track),
    enabled: wanted,
    // One link serves the visit: a second read would start the recording over.
    staleTime: Number.POSITIVE_INFINITY,
  });
};

const LoopButton = ({
  loop,
  time,
  ready,
  onPress,
}: {
  loop: LoopMark;
  time: number;
  ready: boolean;
  onPress: () => void;
}) => (
  <PillButton
    accessibilityHint={
      loop.kind === "looping"
        ? "Stops repeating the passage"
        : "Marks the start of a passage, then its end, to repeat it"
    }
    disabled={!ready || !canPressLoop(loop, time)}
    kind={loop.kind === "off" ? "secondary" : "primary"}
    onPress={onPress}
    size="small"
    symbol="loop"
    testID="practice-loop"
    title={loopLabel(loop)}
  />
);

/** What is playing and how far along it is. Pressing it offers the song's other recordings. */
const TrackName = ({
  name,
  detail,
  onChooseTrack,
  style,
}: {
  name: string;
  detail: string;
  onChooseTrack: (() => void) | null;
  style: StyleProp<ViewStyle>;
}) => (
  <Pressable
    accessibilityHint={
      onChooseTrack === null ? undefined : "Choose another recording"
    }
    accessibilityRole={onChooseTrack === null ? "text" : "button"}
    disabled={onChooseTrack === null}
    onPress={() => {
      onChooseTrack?.();
    }}
    style={style}
    testID="practice-track"
  >
    <View style={styles.name}>
      <AppText font="rowDetail" numberOfLines={1} style={styles.title}>
        {name}
      </AppText>
      {onChooseTrack === null ? null : (
        <Glyph color={colors.inkSecondary} size={10} symbol="chevronUpDown" />
      )}
    </View>
    {detail === "" ? null : (
      <AppText
        color={colors.inkSecondary}
        font="meta"
        numberOfLines={1}
        tabular
      >
        {detail}
      </AppText>
    )}
  </Pressable>
);

/**
 * One recording under the chart: play, speed, and a loop. It follows `applyPlaybackPolicy`, so
 * it pauses when its screen is hidden and never plays in the background.
 */
const TrackControls = ({
  ids,
  track,
  otherKey,
  wanted,
  onPlay,
  rate,
  onRate,
  onChooseTrack,
}: {
  ids: PlanIds;
  track: PlanFile;
  /** The key the recording is in, when it isn't the planned one. */
  otherKey: string | undefined;
  /** Played before, or just chosen from the list: it loads, and starts when it has. */
  wanted: boolean;
  onPlay: () => void;
  rate: number;
  onRate: (rate: number) => void;
  /** Null when this is the song's only recording. */
  onChooseTrack: (() => void) | null;
}) => {
  const visible = useReadVisibility();
  const [loop, setLoop] = useState(NO_LOOP);
  const source = useTrackSource(ids, track, wanted);
  const player = useVideoPlayer(source.data?.uri ?? null, (instance) => {
    instance.timeUpdateEventInterval = TIME_UPDATE_SECONDS;
    instance.preservesPitch = true;
    if (source.data !== undefined) {
      instance.play();
    }
  });
  const { isPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });
  const { status } = useEvent(player, "statusChange", {
    status: player.status,
  });
  const progress = useEvent(player, "timeUpdate");
  useEffect(() => {
    applyPlaybackPolicy(player, visible);
  }, [player, visible]);
  useEffect(() => {
    // The rate applies to a playing recording at once, and to a paused one when it plays.
    setTrackRate(player, rate);
  }, [player, rate]);
  useEffect(() => {
    const onTime = player.addListener("timeUpdate", ({ currentTime }) => {
      keepInLoop(player, loop, currentTime);
    });
    const onEnd = player.addListener("playToEnd", () => {
      loopAfterEnd(player, loop);
    });
    return () => {
      onTime.remove();
      onEnd.remove();
    };
  }, [loop, player]);

  const insets = useSafeAreaInsets();
  // Beside the buttons there, a name would have room for one letter.
  const isLargeText = useAccessibilityTextSize();
  const failed = source.isError || status === "error";
  const ready = status === "readyToPlay";
  const loading = wanted && !failed && !ready;
  const time = progress?.currentTime ?? 0;
  const duration = ready ? player.duration : 0;

  const handlePlay = () => {
    if (failed) {
      void source.refetch();
    } else if (!wanted) {
      onPlay();
    } else if (isPlaying) {
      player.pause();
    } else if (duration > 0 && player.currentTime >= duration) {
      player.replay();
    } else {
      player.play();
    }
  };
  const detail = () => {
    if (failed) {
      return "Couldn’t play. Try again.";
    }
    if (loading) {
      return "Loading…";
    }
    if (!ready) {
      return null;
    }
    return (
      loopPassage(loop) ??
      `${formatPlaybackTime(time)} / ${formatPlaybackTime(duration)}`
    );
  };
  const detailText = [
    otherKey === undefined ? null : `In ${otherKey}`,
    detail(),
  ]
    .filter((part) => part !== null)
    .join(" · ");
  const name = (
    <TrackName
      detail={detailText}
      name={track.name}
      onChooseTrack={onChooseTrack}
      style={isLargeText ? styles.trackAbove : styles.track}
    />
  );

  return (
    <View
      style={[styles.bar, { paddingBottom: insets.bottom + Spacing.sm }]}
      testID="practice-player"
    >
      {isLargeText ? name : null}
      <View style={styles.controls}>
        <PillButton
          disabled={loading}
          iconOnly
          onPress={handlePlay}
          symbol={isPlaying ? "pause" : "play"}
          testID="practice-play"
          title={isPlaying ? "Pause" : "Play"}
        />
        {isLargeText ? null : name}
        <LoopButton
          loop={loop}
          onPress={() => {
            playHaptic("selection");
            setLoop(pressLoop(loop, player.currentTime));
          }}
          ready={ready}
          time={time}
        />
        <PillButton
          accessibilityHint="Changes the playback speed"
          kind={rate === 1 ? "secondary" : "primary"}
          onPress={() => {
            pick("Speed", PLAYBACK_RATES.map(rateLabel), (index) => {
              onRate(PLAYBACK_RATES[index] ?? 1);
            });
          }}
          size="small"
          testID="practice-speed"
          title={rateLabel(rate)}
        />
      </View>
      {ready ? (
        <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
          <Slider
            max={Math.max(1, duration)}
            min={0}
            modifiers={[accessibilityLabel("Playback position")]}
            onValueChange={(value) => {
              seekTrack(player, value);
            }}
            value={time}
          />
        </Host>
      ) : null}
    </View>
  );
};

/** The song's recordings. Speed stays as it was set when another recording is chosen. */
export const TrackPlayer = ({
  ids,
  tracks,
  otherKeys,
  startOn,
  onChoose,
}: {
  ids: PlanIds;
  /** At least one. */
  tracks: readonly PlanFile[];
  otherKeys: OtherKeys;
  /** The recording to offer first, when it isn't the first of them. */
  startOn: PlanFile | null;
  onChoose: (track: PlanFile) => void;
}) => {
  const [inUseId, setInUseId] = useState<string | null>(null);
  const [rate, setRate] = useState(1);
  const track = shownTrack(tracks, inUseId, startOn);
  if (track === undefined) {
    return null;
  }
  return (
    <TrackControls
      ids={ids}
      key={track.id}
      onChooseTrack={
        tracks.length < 2
          ? null
          : () => {
              pick(
                "Recordings",
                tracks.map((file) => {
                  const otherKey = otherKeys.get(file.id);
                  return otherKey === undefined
                    ? file.name
                    : `${file.name} · In ${otherKey}`;
                }),
                (index) => {
                  const chosen = tracks[index];
                  if (chosen !== undefined) {
                    setInUseId(chosen.id);
                    onChoose(chosen);
                  }
                }
              );
            }
      }
      onPlay={() => {
        setInUseId(track.id);
      }}
      onRate={setRate}
      otherKey={otherKeys.get(track.id)}
      rate={rate}
      track={track}
      wanted={inUseId !== null}
    />
  );
};
