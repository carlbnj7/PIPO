import { describe, expect, it } from "vitest";
import { loginErrorMessage, LOGIN_ERRORS, safeNextPath } from "./safe-redirect";

describe("safeNextPath", () => {
  it("keeps paths on this site", () => {
    expect(safeNextPath("/bills")).toBe("/bills");
    expect(safeNextPath("/goals/abc?tab=people#top")).toBe("/goals/abc?tab=people#top");
    expect(safeNextPath("/onboarding", "/x")).toBe("/onboarding");
  });

  it("falls back when missing", () => {
    expect(safeNextPath(null)).toBe("/dashboard");
    expect(safeNextPath(undefined, "/onboarding")).toBe("/onboarding");
    expect(safeNextPath("")).toBe("/dashboard");
  });

  it("blocks links to other websites", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "\\\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "javascript:alert(1)",
      "evil.example",
      "@evil.example",
      "/" + "a".repeat(600),
    ]) {
      expect(safeNextPath(bad), bad).toBe("/dashboard");
    }
  });

  it("normalises dot segments without leaving the site", () => {
    expect(safeNextPath("/../../evil.example")).toBe("/evil.example");
  });
});

describe("loginErrorMessage", () => {
  it("shows only known messages", () => {
    expect(loginErrorMessage(null)).toBeNull();
    expect(loginErrorMessage("reset_other_browser")).toBe(LOGIN_ERRORS.reset_other_browser);
    expect(loginErrorMessage("Your account is locked. Call 0917 000 0000")).toBe(LOGIN_ERRORS.link_invalid);
    expect(loginErrorMessage("__proto__")).toBe(LOGIN_ERRORS.link_invalid);
  });
});
