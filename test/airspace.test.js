import assert from "node:assert/strict";
import test from "node:test";

import { classifyPoint, createChallengePoint, formatCompactAltitude } from "../src/airspace.js";
import { SCENARIOS } from "../src/data.js";

test("classifies the Class B core and each shelf", () => {
  const scenario = SCENARIOS.bravo;
  assert.equal(classifyPoint(scenario, 2, 500).hit.id, "b-core");
  assert.equal(classifyPoint(scenario, 7, 2000).hit.id, "b-inner");
  assert.equal(classifyPoint(scenario, 15, 4000).hit.id, "b-mid");
  assert.equal(classifyPoint(scenario, 25, 7000).hit.id, "b-outer");
});

test("uses half-open boundaries so adjacent rings do not overlap", () => {
  const scenario = SCENARIOS.bravo;
  assert.equal(classifyPoint(scenario, 5, 2000).hit.id, "b-inner");
  assert.equal(classifyPoint(scenario, 10, 4000).hit.id, "b-mid");
  assert.equal(classifyPoint(scenario, 20, 7000).hit.id, "b-outer");
  assert.equal(classifyPoint(scenario, 30, 7000).hit, null);
});

test("classification includes underlying layers independently of display state", () => {
  const result = classifyPoint(SCENARIOS.delta, 6, 400);
  assert.equal(result.hit.cls, "G");
});

test("challenge points stay inside their selected layer", () => {
  const point = createChallengePoint(SCENARIOS.charlie, () => 0.5);
  const classified = classifyPoint(SCENARIOS.charlie, point.distance, point.altitude);
  assert.equal(classified.hit.id, point.layer.id);
});

test("formats flight levels and surface labels", () => {
  assert.equal(formatCompactAltitude(0), "SFC");
  assert.equal(formatCompactAltitude(18000), "FL 180");
  assert.equal(formatCompactAltitude(3500), "3.5k");
});
