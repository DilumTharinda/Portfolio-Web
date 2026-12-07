import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { captureTrpcBeforeSnapshot, recordTrpcAuditEvent, shouldAuditTrpcRequest } from "../services/audit";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
const auditMiddleware = t.middleware(async opts => {
  const { ctx, path, type, input, next } = opts;
  if (!shouldAuditTrpcRequest(path, type)) return next();

  const beforeData = type === "mutation" && ctx.user?.role === "admin"
    ? await captureTrpcBeforeSnapshot(path, input)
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
    });
  }
  return result;
});

export const publicProcedure = t.procedure.use(auditMiddleware);

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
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

export const adminProcedure = publicProcedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);
