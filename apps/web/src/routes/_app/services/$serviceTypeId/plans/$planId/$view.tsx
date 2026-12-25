import { createFileRoute, redirect } from "@tanstack/react-router";

import { DashboardPage } from "@/components/dashboard-page";
import {
  assertPlanView,
  getPlanViewLabel,
  planViewFeatures,
} from "@/lib/app-routes";
import { featureGuard } from "@/lib/features";
import { pageTitle } from "@/lib/page-title";
import { planWorkspaceSearchSchema } from "@/lib/route-search";
import { planSlotLink } from "@/lib/schedule-navigation";

const PlanWorkspacePage = () => {
  const { serviceTypeId, planId, view } = Route.useParams();
  return (
    <DashboardPage serviceTypeId={serviceTypeId} planId={planId} view={view} />
  );
};

export const Route = createFileRoute(
  "/_app/services/$serviceTypeId/plans/$planId/$view"
)({
  params: {
    parse: ({ view }) => {
      assertPlanView(view);
      return { view };
    },
    stringify: ({ view }) => ({ view }),
  },
  validateSearch: planWorkspaceSearchSchema,
  beforeLoad: async ({ context, params, search }) => {
    if (params.view === "assign" && search.positionId === undefined) {
      redirect({
        ...planSlotLink({
          ...params,
          view: "lineup",
          teamId: null,
          positionId: null,
        }),
        replace: true,
        throw: true,
      });
    }
    const flag = planViewFeatures[params.view];
    if (flag !== undefined) {
      await featureGuard(flag)({ context });
    }
  },
  head: ({ params }) => ({
    meta: [{ title: pageTitle(getPlanViewLabel(params.view)) }],
  }),
  component: PlanWorkspacePage,
});
