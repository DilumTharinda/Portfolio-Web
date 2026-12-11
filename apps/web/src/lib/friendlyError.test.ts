import { describe, expect, it } from "vitest";
import { getFriendlyErrorMessage } from "./friendlyError";

describe("getFriendlyErrorMessage", () => {
  it("hides raw technical/system errors behind a friendly fallback", () => {
    expect(
      getFriendlyErrorMessage(
        new Error("PostgresError: relation \"users\" does not exist at ECONNREFUSED"),
        "Could not save changes."
      )
    ).toBe("Could not save changes.");
    expect(
      getFriendlyErrorMessage("DATABASE_URL is missing", "Service unavailable.")
    ).toBe("Service unavailable.");
  });

  it("preserves clean user-facing error messages", () => {
    expect(
      getFriendlyErrorMessage(
        new Error("Too many requests. Please try again later."),
        "Fallback"
      )
    ).toBe("Too many requests. Please try again later.");
  });

  it("handles null/undefined errors safely", () => {
    expect(getFriendlyErrorMessage(null, "Something went wrong.")).toBe("Something went wrong.");
  });
});
