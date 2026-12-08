import { router } from "../middleware/auth";
import { systemRouter } from "../controllers/systemController";
import { authRouter } from "../controllers/authController";
import { portfolioRouter } from "../controllers/portfolioController";
import { adminRouter } from "../controllers/adminController";

const publicProcedures = portfolioRouter._def.procedures;
const adminProcedures = adminRouter._def.procedures;
const clashes = Object.keys(publicProcedures).filter(name => name in adminProcedures);
if (clashes.length) {
  throw new Error(`Duplicate portfolio procedure names: ${clashes.join(", ")}`);
}

export const appRouter = router({
  system: systemRouter,
  auth: authRouter,
  portfolio: router({
    // Public procedures
    ...publicProcedures,
    // Admin procedures
    ...adminProcedures,
  }),
});

export type AppRouter = typeof appRouter;
