export const SITE = {
  name: "Kharcha",
  title: "Kharcha: Expense tracker with tags, budgets and insights",
  description:
    "Track what you spend each week, month and year. Add past expenses, tag events like a wedding or New Year, set budgets and paste bank SMS alerts. Private: everything stays on your device.",
  keywords: ["expense tracker", "kharcha", "daily expense tracker India", "budget app", "monthly expenses", "spending tracker", "UPI expense tracker"],
} as const;

export function getSiteUrl(): string {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const raw = process.env.NEXT_PUBLIC_SITE_URL || (vercelHost ? `https://${vercelHost}` : "http://localhost:3000");
  return raw.replace(/\/+$/, "");
}
