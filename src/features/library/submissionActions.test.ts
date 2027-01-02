import { describe, expect, it } from "vitest";
import { actionFor } from "./submissionActions";

describe("actionFor", () => {
  it("pending and rejected can be deleted by the recorder", () => {
    expect(actionFor("pending", false).kind).toBe("delete");
    expect(actionFor("rejected", false).kind).toBe("delete");
    expect(actionFor("removed", false).kind).toBe("delete");
  });
  it("approved and published can only be reported to an admin, once", () => {
    expect(actionFor("approved", false).kind).toBe("requestRemoval");
    expect(actionFor("published", false).kind).toBe("requestRemoval");
    expect(actionFor("published", true).kind).toBe("removalPending");
  });
  it("deleting always says the phone copy is kept", () => {
    for (const s of ["pending", "rejected", "removed"] as const) {
      const a = actionFor(s, false);
      expect(
        a.kind === "delete" && a.body.includes("copy on this phone is kept"),
      ).toBe(true);
    }
  });
});
