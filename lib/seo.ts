import { DISTRICTS, type District } from "./constants";

export const siteUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const districtSlug = (d: string) => d.toLowerCase().replace(/\s+/g, "-");
export const districtFromSlug = (slug: string): District | undefined => DISTRICTS.find((d) => districtSlug(d) === slug);
