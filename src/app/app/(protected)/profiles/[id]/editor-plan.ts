import {
  can,
  effectivePlan,
  type Organization,
  PLAN_LIMITS,
} from '@/modules/platform';

import type { EditorPlan } from './profile-preview';

/** Изчислява се на сървъра — клиентският код не тълкува `plan`. */
export function editorPlan(
  org: Pick<Organization, 'plan' | 'planExpiresAt'>,
): EditorPlan {
  return {
    customTheme: can(org, 'customTheme'),
    branding: !can(org, 'noBranding'),
    maxLinks: PLAN_LIMITS[effectivePlan(org)].links,
  };
}
