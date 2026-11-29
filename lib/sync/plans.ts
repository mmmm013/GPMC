/**
 * The music supervisor plans. GD, 2026-11-29, on the pricing put to him: "yes, build it that way."
 *
 *   Solo   $29/mo  one supervisor: the full catalog, search by mood/feel/moment, streaming only,
 *                  saved lists, "Request a license".
 *   Team   $79/mo  up to 5 people: Solo + shared lists + the automated "find me the moment".
 *   Studio $199/mo agencies and studios: Team + priority license answers + custom pulls per project.
 *   Yearly at 2 months free: $290 / $790 / $1,990. Every plan starts with a 30-day free trial.
 *   Licenses are always quoted separately by GD per use. The subscription buys access and speed, never rights.
 *
 * Studio seats: 15. GD named "more" than Team's 5 and no number; GD, 2026-11-29: "yes to all" -- Studio = 15.
 * THIS FILE IS THE ONE PLACE THE PRICES LIVE. Stripe is handed them at checkout (lib/sync/billing.ts, inline
 * price_data), so nothing has to be set up in Stripe first. The guard (scripts/sync/audit-sync.mjs) holds them.
 */
export type PlanKey = 'solo' | 'team' | 'studio';
export type Interval = 'month' | 'year';

export type Plan = {
  key: PlanKey;
  name: string;
  who: string;
  seats: number;
  monthly: number;
  yearly: number;
  features: string[];
  findTheMoment: boolean;
  sharedLists: boolean;
  priority: boolean;
  customPulls: boolean;
};

export const TRIAL_DAYS = 30;

export const PLANS: Plan[] = [
  {
    key: 'solo',
    name: 'Solo',
    who: 'One supervisor',
    seats: 1,
    monthly: 29,
    yearly: 290,
    features: [
      'The full catalog',
      'Search by mood, feel and moment',
      'Pick a length: :15, :30, :60 or the full song',
      'Stream every song',
      'Saved lists',
      'Request a license',
    ],
    findTheMoment: false,
    sharedLists: false,
    priority: false,
    customPulls: false,
  },
  {
    key: 'team',
    name: 'Team',
    who: 'Up to 5 people',
    seats: 5,
    monthly: 79,
    yearly: 790,
    features: [
      'Everything in Solo',
      'Shared lists for your team',
      'Find me the moment: describe the scene, get the exact sections that fit, with start and end times',
    ],
    findTheMoment: true,
    sharedLists: true,
    priority: false,
    customPulls: false,
  },
  {
    key: 'studio',
    name: 'Studio',
    who: 'Agencies and studios, up to 15 people',
    seats: 15,
    monthly: 199,
    yearly: 1990,
    features: ['Everything in Team', 'Priority answers on license requests', 'Custom pulls for each project'],
    findTheMoment: true,
    sharedLists: true,
    priority: true,
    customPulls: true,
  },
];

export const planOf = (key: string | null | undefined): Plan | null => PLANS.find((p) => p.key === key) ?? null;

/** What Stripe charges, in cents. */
export const cents = (plan: Plan, interval: Interval) => (interval === 'year' ? plan.yearly : plan.monthly) * 100;

export const money = (n: number) => `$${n.toLocaleString('en-US')}`;
