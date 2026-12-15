import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../../drizzle/schema";
import { authenticateRequest, SessionUnavailableError } from "../services/session";
import { getAuditRequestId } from "../services/audit";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  requestId: string;
  /** True when the session could not be verified due to a temporary backend error. */
  authUnavailable?: boolean;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null;
  let authUnavailable = false;
  try {
    user = await authenticateRequest(opts.req);
  } catch (error) {
    // Authentication is optional for public procedures.
    user = null;
    authUnavailable = error instanceof SessionUnavailableError;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    authUnavailable,
    requestId: getAuditRequestId(opts.req),
  };
}
