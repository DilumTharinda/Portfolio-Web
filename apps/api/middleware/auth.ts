import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { clearPublicCache } from "../services/publicCache";
import { captureTrpcBeforeSnapshot, recordTrpcAuditEvent, shouldAuditTrpcRequest } from "../services/audit";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const mergeRouters = t.mergeRouters;
const auditMiddleware = t.middleware(async opts => {
  const { ctx, path, type, input, next } = opts;
  if (!shouldAuditTrpcRequest(path, type)) return next();

  const beforeData = type === "mutation" && ctx.user?.role === "admin"
    ? await captureTrpcBeforeSnapshot(path, input).catch(() => null)
    : null;
  const result = await next();

  if (result.ok) {
    await recordTrpcAuditEvent({
      path,
      input,
      outcome: "success",
      isRead: type === "query",
      result: result.data,
      beforeData,
      context: {
        req: ctx.req,
        requestId: ctx.requestId,
        user: ctx.user,
      },
    }).catch(error => {
      console.error("[Audit] Failed to record tRPC event", { path, error });
    });
  }
  return result;
});

const cacheInvalidation = t.middleware(async ({ ctx, type, next }) => {
  const result = await next();
  if (type === "mutation" && result.ok && ctx.user?.role === "admin") {
    clearPublicCache();
  }
  return result;
});

export const publicProcedure = t.procedure.use(auditMiddleware).use(cacheInvalidation);

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    if (ctx.authUnavailable) {
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: "Service temporarily unavailable. Please retry.",
      });
    }
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = publicProcedure.use(requireUser);

export const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== 'admin') {
    throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
  }
  return next({ ctx });
});
