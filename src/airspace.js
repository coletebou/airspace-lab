import { CLASS_PRIORITY } from "./data.js";

const priority = new Map(CLASS_PRIORITY.map((cls, index) => [cls, CLASS_PRIORITY.length - index]));

export function formatAltitude(value) {
  return `${Math.round(value).toLocaleString("en-US")} ft MSL`;
}

export function formatCompactAltitude(value) {
  if (value === 0) return "SFC";
  if (value >= 18000 && value % 100 === 0) return `FL ${Math.round(value / 100)}`;
  return `${(value / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })}k`;
}

export function formatDistance(value) {
  return `${Number(value).toFixed(1)} NM`;
}

export function classifyPoint(scenario, distance, altitude) {
  const candidates = scenario.layers.filter(
    (layer) =>
      distance >= layer.r0 &&
      distance < layer.r1 &&
      altitude >= layer.bottom &&
      altitude < layer.top,
  );

  candidates.sort((a, b) => priority.get(b.cls) - priority.get(a.cls));
  return {
    hit: candidates[0] ?? null,
    candidates,
  };
}

export function createChallengePoint(scenario, random = Math.random) {
  const layers = scenario.layers;
  const target = layers[Math.floor(random() * layers.length)];
  const radialPadding = Math.min(0.4, (target.r1 - target.r0) * 0.12);
  const verticalPadding = Math.min(200, (target.top - target.bottom) * 0.12);
  const distance =
    target.r0 +
    radialPadding +
    random() * Math.max(0, target.r1 - target.r0 - radialPadding * 2);
  const altitude =
    target.bottom +
    verticalPadding +
    random() * Math.max(0, target.top - target.bottom - verticalPadding * 2);

  return {
    distance: Math.round(distance * 10) / 10,
    altitude: Math.round(altitude / 100) * 100,
    layer: target,
  };
}
