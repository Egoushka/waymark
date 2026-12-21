import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, toCsv } from "../src/lib/csv";

test("csv neutralises spreadsheet formula cells", () => {
  assert.equal(csvCell("=SUM(A1:A9)"), "'=SUM(A1:A9)");
  assert.equal(csvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
  assert.equal(csvCell("-2+3"), "'-2+3");
  assert.equal(csvCell("@SUM(1,2)"), `"'@SUM(1,2)"`);
  assert.equal(csvCell("\t=1"), "'=1");
  assert.equal(csvCell("\r=1"), "'=1");
});

test("csv keeps numeric negatives as numbers and quotes separators", () => {
  assert.equal(csvCell(-5), "-5");
  assert.equal(csvCell('hello, "world"'), '"hello, ""world"""');
  assert.equal(csvCell({ a: 1 }), '"{""a"":1}"');
  assert.equal(toCsv(["a", "b"], [[1, "=x"]]), "a,b\n1,'=x\n");
});
