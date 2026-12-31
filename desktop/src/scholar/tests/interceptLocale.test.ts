import { afterEach, expect, it } from "vitest";
import { selectLabels } from "../labels";
import { dataset } from "../statistics/stats";
import { design, interceptHeader } from "../statistics/design";
import { modelPacket } from "../statistics/audit";
import { ols } from "../statistics/regression";

afterEach(() => selectLabels("ko", {}));
it("exports a reproducible model when a column name is also the translated intercept", () => {
  const data = dataset("y,Achsenabschnitt\n2,1\n5,2\n5,3\n7,4\n10,5\n13,6", true, ",");
  function fit() {
    const d = design(data, { continuous: ["Achsenabschnitt"], factors: [], pairs: [] }, { column: "y" });
    const packet = modelPacket(d, { type: "ols", value: ols(d.matrix, d.y), hc3: false }, .95);
    expect(packet.meta.labels).toEqual(["절편", "Achsenabschnitt"]);
    return packet;
  }
  const before = fit();
  selectLabels("de", { "절편": "Achsenabschnitt" });
  expect(fit()).toEqual(before);
  expect(interceptHeader(["x"])).toBe("Achsenabschnitt");
  expect(interceptHeader(["Achsenabschnitt"])).toBe("Achsenabschnitt (β₀)");
  expect(interceptHeader(["Achsenabschnitt", "Achsenabschnitt (β₀)"])).toBe("Achsenabschnitt (β₀)′");
});
