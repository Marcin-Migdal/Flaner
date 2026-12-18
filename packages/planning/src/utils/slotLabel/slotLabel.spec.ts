import { enUS, pl } from "date-fns/locale";
import { slotLabel } from "./slotLabel";

describe("slotLabel", () => {
  it("names one day with its weekday and month", () => {
    expect(slotLabel({ start: "2026-12-18", end: "2026-12-18" }, enUS)).toBe("Fri 18 Dec");
  });

  it("names the month once for a range inside one month", () => {
    expect(slotLabel({ start: "2026-12-18", end: "2026-12-20" }, pl)).toBe("pt 18 – niedz 20 gru");
    expect(slotLabel({ start: "2026-12-18", end: "2026-12-20" }, pl, "MMMM")).toBe("pt 18 – niedz 20 grudnia");
  });

  it("names both months for a range across months", () => {
    expect(slotLabel({ start: "2026-12-30", end: "2027-01-01" }, enUS)).toBe("Wed 30 Dec – Fri 1 Jan");
  });
});
