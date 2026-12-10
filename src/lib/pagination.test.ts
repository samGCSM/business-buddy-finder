import { expect, it } from "bun:test";
import { paginate, readPageSize, togglePageSelection, loadAllPages } from "./pagination";
const rows = Array.from({ length: 972 }, (_, i) => i + 1);
it("defaults to 50 and supports 25 and 100", () => {
  expect(paginate(rows).rows).toHaveLength(50);
  expect(paginate(rows, 2, 25).rows).toEqual(rows.slice(25, 50));
  expect(paginate(rows, 2, 100).from).toBe(101);
  expect(paginate(rows, 2, 100).to).toBe(200);
});
it("shows the final partial page and clamps after deleting", () => {
  expect(paginate(rows, 20).rows).toHaveLength(22);
  expect(paginate(rows.slice(0, 950), 20).page).toBe(19);
  expect(paginate(rows, -5).page).toBe(1);
});
it("All shows every row, including more than 1000", () => {
  expect(paginate(Array.from({ length: 1501 }), 7, "all").rows).toHaveLength(1501);
  expect(paginate(rows, 7, "all").page).toBe(1);
});
it("empty results show zero with one page", () => {
  expect(paginate([], 10)).toEqual({ rows: [], page: 1, pageCount: 1, total: 0, from: 0, to: 0 });
});
it("invalid saved size falls back to 50", () => {
  expect(readPageSize("100")).toBe(100);
  expect(readPageSize("all")).toBe("all");
  expect(readPageSize("0")).toBe(50);
  expect(readPageSize(null)).toBe(50);
});
it("select all affects only the current page and keeps other selections", () => {
  const selected = togglePageSelection(new Set(["a"]), ["b", "c"]);
  expect([...selected]).toEqual(["a", "b", "c"]);
  expect([...togglePageSelection(selected, ["b", "c"])]).toEqual(["a"]);
  expect([...togglePageSelection(new Set(["b"]), ["b", "c"])]).toEqual(["b", "c"]);
});
it("loads beyond 1000 and rejects a failed batch rather than returning incomplete rows", async () => {
  const all = Array.from({ length: 1501 }, (_, i) => i);
  expect(await loadAllPages(async (from, to) => all.slice(from, to + 1))).toEqual(all);
  await expect(loadAllPages(async (from) => { if (from) throw new Error("failed"); return all.slice(0, 1000); })).rejects.toThrow("failed");
});
