import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useProductClient } from "../../app-shell/queries";
import {
  NothingSelected,
  TwoPane,
  useTwoPanes,
} from "../../app-shell/two-pane";
import { LIST_PANE_WIDTH } from "../../app-shell/two-pane-layout";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { EmptyState } from "../../components/empty-state";
import { FloatingGlassBar } from "../../components/floating-glass-bar";
import { ReadStatus } from "../plan/read-status";
import { planReads } from "../plan/reads";
import { useUsualGroups } from "../plan/usual-staffing";
import { AddPositionSheet } from "./add-position-sheet";
import { AssignList } from "./assign-list";
import { CandidatePane, CandidateSheet } from "./candidate-detail";
import { slotKey } from "./presentation";
import { SomeoneElse } from "./someone-else";
import { AssignToolbar } from "./toolbar";
import { useAssignModel } from "./use-assign-model";

const styles = StyleSheet.create({
  offerBeside: {
    bottom: 0,
    left: 0,
    position: "absolute",
    top: 0,
    width: LIST_PANE_WIDTH,
  },
});

/** How long the next-open offer floats before it dismisses itself, as in Swift. */
const OFFER_SECONDS = 8;

/**
 * After filling a position's last slot: a floating offer to go to the next open one. Keyed by
 * that position, so a new offer restarts the timer; `onDismiss` is stable.
 */
const NextOpenOffer = ({
  beside,
  name,
  onNext,
  onDismiss,
}: {
  /** Whether the list shares the screen, so the offer stays over the list. */
  beside: boolean;
  name: string;
  onNext: () => void;
  onDismiss: () => void;
}) => {
  useEffect(() => {
    const timer = setTimeout(onDismiss, OFFER_SECONDS * 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [onDismiss]);
  // Its own provider measures this screen's safe area, which (unlike the window's) ends above
  // the tab bar, so the bar floats over the list rather than under the tabs.
  return (
    <SafeAreaProvider
      style={beside ? styles.offerBeside : StyleSheet.absoluteFill}
      pointerEvents="box-none"
    >
      <FloatingGlassBar
        actions={[
          {
            id: "next-open",
            title: `Next: ${name}`,
            systemImage: "chevron.right",
            isProminent: true,
            onPress: onNext,
            testID: "assign-next-open-offer",
          },
          {
            id: "next-open-dismiss",
            title: "Dismiss",
            systemImage: "xmark",
            showsTitle: false,
            onPress: onDismiss,
          },
        ]}
      />
    </SafeAreaProvider>
  );
};

const AssignLoaded = (props: Parameters<typeof useAssignModel>[0]) => {
  const model = useAssignModel(props);
  const beside = useTwoPanes();
  if (model === null) {
    return (
      <EmptyState
        title="Position not found"
        artwork="plan"
        description="This plan has no team positions yet."
      />
    );
  }
  // Narrowed once for the callbacks below.
  const { next, detail } = model;
  // Stable, so the search options and the offer's timer keep them across renders.
  const { setFilter: handleSearch, dismissNext: handleDismissNext } = model;
  const detailProps =
    detail === undefined
      ? null
      : {
          person: detail,
          songsDone: model.addable.includes(detail)
            ? model.songsDone.of(detail.id)
            : null,
          ledSongs: model.ledSongs,
          slot: model.slot,
          date: model.date,
          zone: model.zone,
          busy: model.scheduling.has(detail.id),
          notNotified: model.notNotified(detail.id),
          canSchedule: model.canSchedule,
          showsPersonLink: model.features.data?.people === true,
          onAdd: () => {
            const changes = model.ledSongs?.changes ?? [];
            if (changes.length === 0) {
              model.add(detail);
              return;
            }
            // The Undo bar would be under the sheet.
            if (!beside) {
              model.setSelected(null);
            }
            model.addWithKeys(detail, changes);
          },
          onStatus: () => {
            model.showStatus(model.rosterPerson(detail));
          },
          onRemove: () => {
            if (!beside) {
              model.setSelected(null);
            }
            model.unschedule(model.rosterPerson(detail));
          },
        };
  return (
    <>
      <TwoPane
        list={<AssignList model={model} beside={beside} />}
        detail={
          detailProps === null ? (
            <NothingSelected artwork="people" title="No one selected" />
          ) : (
            <CandidatePane key={detailProps.person.id} {...detailProps} />
          )
        }
      />
      <AssignToolbar
        title={model.slot.position.name}
        subtitle={`${model.slot.group.teamName} · ${formatCalendarDateLabel(model.date, model.zone, "weekdayMonthDay")}`}
        groups={model.groups}
        selection={slotKey(model.slot)}
        canAddPosition={model.canSchedule}
        onSelect={(slot) => {
          model.selectSlot(slot);
        }}
        onAddPosition={() => {
          model.setAdding("position");
        }}
        onAddTeam={() => {
          model.setAdding("team");
        }}
        history={model.history}
        onHistory={() => {
          model.toggleHistory();
        }}
        onNext={
          next === undefined
            ? undefined
            : () => {
                model.selectSlot(next);
              }
        }
        onSearch={handleSearch}
      />

      {model.offersNext && next !== undefined ? (
        <NextOpenOffer
          key={slotKey(next)}
          beside={beside}
          name={next.position.name}
          onNext={() => {
            model.selectSlot(next);
          }}
          onDismiss={handleDismissNext}
        />
      ) : null}
      {beside || detailProps === null ? null : (
        <CandidateSheet
          {...detailProps}
          onClose={() => {
            model.setSelected(null);
          }}
        />
      )}
      {model.adding === null ? null : (
        <AddPositionSheet
          serviceTypeId={props.ids.serviceTypeId}
          groups={model.groups}
          team={model.adding === "team" ? undefined : model.slot.group}
          onClose={() => {
            model.setAdding(null);
          }}
          onAdd={(position) => {
            model.addPosition(position);
          }}
        />
      )}
      {model.searching ? (
        <SomeoneElse
          onClose={() => {
            model.setSearching(false);
          }}
          onPick={(person) => {
            model.add(person, true);
          }}
        />
      ) : null}
    </>
  );
};

export const AssignScreen = () => {
  const params = useLocalSearchParams<{
    "service-type-id": string;
    "plan-id": string;
    teamId?: string;
    positionId?: string;
  }>();
  const context = useProductClient();
  const baseIds = {
    serviceTypeId: params["service-type-id"],
    planId: params["plan-id"],
  };
  const plan = useQuery(planReads.plan(context, baseIds));
  const ids = { ...baseIds, seriesId: plan.data?.seriesId ?? undefined };
  const groups = useQuery({
    ...planReads.groups(context, ids),
    enabled: plan.data !== undefined,
  });
  const usual = useUsualGroups(
    ids.serviceTypeId,
    plan.data?.sortDate,
    groups.data
  );
  if (plan.data === null) {
    return (
      <EmptyState
        title="Plan unavailable"
        artwork="plan"
        description="This plan could not be loaded."
      />
    );
  }
  if (usual.groups === undefined || plan.data?.sortDate === undefined) {
    return (
      <ScrollView
        contentContainerStyle={{ padding: 16 }}
        contentInsetAdjustmentBehavior="automatic"
      >
        <ReadStatus
          error={groups.error ?? plan.error}
          retry={() => {
            void groups.refetch();
            void plan.refetch();
          }}
        />
      </ScrollView>
    );
  }
  return (
    <AssignLoaded
      key={`${context.scope}:${ids.planId}`}
      ids={ids}
      groups={usual.groups}
      date={plan.data.sortDate}
      teamId={params.teamId}
      positionId={params.positionId}
    />
  );
};
