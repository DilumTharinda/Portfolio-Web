import { z } from "zod";

// Allow empty, app-relative (/media/...), or http(s)/mailto URLs. Blocks javascript:/data: schemes.
export const safeUrl = z.string().max(2048).refine(
  v => v === "" || v.startsWith("/") && !v.startsWith("//") || /^(https?:\/\/|mailto:)/i.test(v),
  { message: "Invalid URL" }
);
