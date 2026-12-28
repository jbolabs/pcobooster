import type { PlanView } from "@pcobooster/planning-center-models/plan-overview";
import {
  Clock,
  Columns,
  FileText,
  Headphones,
  LayoutGrid,
  ListMusic,
  UserPlus,
} from "@pcobooster/ui/icons";
import type { Icon } from "@pcobooster/ui/icons";

export const planViewIcons: Record<PlanView, Icon> = {
  overview: LayoutGrid,
  assign: UserPlus,
  lineup: Columns,
  plan: ListMusic,
  times: Clock,
  practice: Headphones,
  brief: FileText,
};
