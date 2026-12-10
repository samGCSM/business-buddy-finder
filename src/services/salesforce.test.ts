import { describe, expect, test } from "bun:test";
import { SENT_TO_SF_STATUS, isSentToSalesforce, markSentToSalesforce } from "./salesforce";

describe("showing a send to Salesforce without a refresh", () => {
  const list = [
    { id: "a", status: "Warm Lead", business_name: "Apex" },
    { id: "b", status: "New", business_name: "Gold Standard" },
    { id: "c", status: null, business_name: "Third" },
  ];

  test('only the sent prospects become exactly "Sent to SF"', () => {
    const next = markSentToSalesforce(list, ["a", "c"]);
    expect(next.map((p) => p.status)).toEqual(["Sent to SF", "New", "Sent to SF"]);
    expect(SENT_TO_SF_STATUS).toBe("Sent to SF");
    expect(next.filter((p) => isSentToSalesforce(p.status)).map((p) => p.id)).toEqual(["a", "c"]);
    expect(next[0].business_name).toBe("Apex");
    expect(list[0].status).toBe("Warm Lead"); // the original list is not altered
  });

  test("a failed send changes nothing on screen", () => {
    expect(markSentToSalesforce(list, [])).toBe(list);
  });
});
