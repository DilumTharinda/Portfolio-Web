import { describe, expect, it } from "vitest";
import { getSafeHref } from "./safeUrl";

describe("getSafeHref", () => {
  it("allows safe https, http, and app-relative paths", () => {
    expect(getSafeHref("https://github.com/DilumTharinda")).toBe("https://github.com/DilumTharinda");
    expect(getSafeHref("http://example.com/docs")).toBe("http://example.com/docs");
    expect(getSafeHref("/media/cv/resume.pdf")).toBe("/media/cv/resume.pdf");
  });

  it("blocks javascript:, data:, vbscript:, and protocol-relative URLs", () => {
    expect(getSafeHref("javascript:alert(1)")).toBeUndefined();
    expect(getSafeHref("JAVASCRIPT:alert(1)")).toBeUndefined();
    expect(getSafeHref("data:text/html,<script>alert(1)</script>")).toBeUndefined();
    expect(getSafeHref("vbscript:msgbox(1)")).toBeUndefined();
    expect(getSafeHref("//evil.example.com/phish")).toBeUndefined();
    expect(getSafeHref("")).toBeUndefined();
    expect(getSafeHref(null)).toBeUndefined();
  });
});
