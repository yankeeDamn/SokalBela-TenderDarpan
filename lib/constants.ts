export const DISTRICTS = [
  "Alipurduar", "Bankura", "Birbhum", "Cooch Behar", "Dakshin Dinajpur", "Darjeeling", "Hooghly",
  "Howrah", "Jalpaiguri", "Jhargram", "Kalimpong", "Kolkata", "Malda", "Murshidabad", "Nadia",
  "North 24 Parganas", "Paschim Bardhaman", "Paschim Medinipur", "Purba Bardhaman",
  "Purba Medinipur", "Purulia", "South 24 Parganas", "Uttar Dinajpur",
] as const;
export type District = (typeof DISTRICTS)[number];

export const PORTALS = ["tenders.wb.gov.in", "wbtenders.gov.in", "bidplus.gem.gov.in"] as const;
export type Portal = (typeof PORTALS)[number];

export const CATEGORIES = [
  "Civil Works", "Electrical", "Medical/Hospital Supplies", "Stationery/Printing",
  "Catering/Food", "IT/Hardware", "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const PLANS = {
  MONTHLY: { code: "MONTHLY", name: "Monthly Contractor Pass", amount: 499, days: 30 },
  ANNUAL: { code: "ANNUAL", name: "Annual Pro Pass", amount: 3999, days: 365 },
} as const;
export type PlanCode = keyof typeof PLANS;

export const TRIAL_DAYS = 7;
export const TRIAL_CTA = "Start 7-Day Free WhatsApp Alert Trial to Unlock";
