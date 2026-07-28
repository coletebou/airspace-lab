import {
  ArrowRight,
  BookOpen,
  Box,
  Check,
  CircleHelp,
  createIcons,
  Map as MapIcon,
  MousePointer2,
  PanelLeft,
  RotateCcw,
  Scan,
  ShieldAlert,
  Shuffle,
  TriangleAlert,
  X,
} from "lucide";

import "./styles.css";
import {
  classifyPoint,
  createChallengePoint,
  formatAltitude,
  formatCompactAltitude,
  formatDistance,
} from "./airspace.js";
import { CLASS_INFO, SCENARIOS } from "./data.js";
import { AirspaceScene } from "./scene.js";

const elements = {
  canvas: document.querySelector("#scene"),
  webglFallback: document.querySelector("#webglFallback"),
  scenarioCode: document.querySelector("#scenarioCode"),
  scenarioTitle: document.querySelector("#scenarioTitle"),
  scenarioNote: document.querySelector("#scenarioNote"),
  sceneLegend: document.querySelector("#sceneLegend"),
  azimuthReadout: document.querySelector("#azimuthReadout"),
  distance: document.querySelector("#distance"),
  altitude: document.querySelector("#altitude"),
  distanceOut: document.querySelector("#distanceOut"),
  altitudeOut: document.querySelector("#altitudeOut"),
  distanceMax: document.querySelector("#distanceMax"),
  altitudeMax: document.querySelector("#altitudeMax"),
  altitudeRuler: document.querySelector("#altitudeRuler"),
  probeSummary: document.querySelector("#probeSummary"),
  layerToggles: document.querySelector("#layerToggles"),
  showAllLayers: document.querySelector("#showAllLayers"),
  showSlice: document.querySelector("#showSlice"),
  showLabels: document.querySelector("#showLabels"),
  showUnderlying: document.querySelector("#showUnderlying"),
  randomPoint: document.querySelector("#randomPoint"),
  resetView: document.querySelector("#resetView"),
  helpButton: document.querySelector("#helpButton"),
  helpDialog: document.querySelector("#helpDialog"),
  closeHelp: document.querySelector("#closeHelp"),
  challengePrompt: document.querySelector("#challengePrompt"),
  answerGrid: document.querySelector("#answerGrid"),
  answerFeedback: document.querySelector("#answerFeedback"),
  nextChallenge: document.querySelector("#nextChallenge"),
  scoreValue: document.querySelector("#scoreValue"),
  briefTitle: document.querySelector("#briefTitle"),
  briefNote: document.querySelector("#briefNote"),
  scenarioFacts: document.querySelector("#scenarioFacts"),
};

const state = {
  scenarioKey: "bravo",
  distance: 8,
  altitude: 3500,
  visibleClasses: new Set(["A", "B", "C", "D", "E", "G", "X"]),
  challenge: null,
  score: { correct: 0, attempted: 0 },
};

const usedIcons = {
  ArrowRight,
  BookOpen,
  Box,
  Check,
  CircleHelp,
  Map: MapIcon,
  MousePointer2,
  PanelLeft,
  RotateCcw,
  Scan,
  ShieldAlert,
  Shuffle,
  TriangleAlert,
  X,
};

const scene = new AirspaceScene(elements.canvas, {
  onViewChange: (degrees) => {
    elements.azimuthReadout.textContent = `View ${String(degrees).padStart(3, "0")}°`;
  },
  onUnavailable: () => {
    elements.webglFallback.hidden = false;
  },
});

function currentScenario() {
  return SCENARIOS[state.scenarioKey];
}

function classesInScenario() {
  return [...new Set(currentScenario().layers.map((layer) => layer.cls))];
}

function syncIcons() {
  createIcons({ icons: usedIcons });
}

function updateProbe() {
  state.distance = Number(elements.distance.value);
  state.altitude = Number(elements.altitude.value);
  elements.distanceOut.textContent = formatDistance(state.distance);
  elements.altitudeOut.textContent = formatAltitude(state.altitude);

  const { hit } = classifyPoint(currentScenario(), state.distance, state.altitude);
  if (!hit) {
    elements.probeSummary.innerHTML = `
      <div class="probe-class probe-class--outside">
        <span class="probe-letter">—</span>
        <div>
          <span class="eyebrow">Probe result</span>
          <h2>Outside this model</h2>
        </div>
      </div>
      <p>No layer is defined here. On a flight, continue with the current sectional or TAC.</p>
    `;
  } else {
    const info = CLASS_INFO[hit.cls];
    elements.probeSummary.innerHTML = `
      <div class="probe-class" style="--class-color: ${info.color}">
        <span class="probe-letter">${info.shortName}</span>
        <div>
          <span class="eyebrow">Probe result</span>
          <h2>${info.name}</h2>
        </div>
      </div>
      <div class="probe-boundary">
        <span><small>Area</small>${hit.label}</span>
        <span><small>Floor</small>${formatCompactAltitude(hit.bottom)}</span>
        <span><small>Ceiling</small>${formatCompactAltitude(hit.top)}</span>
      </div>
      <p><strong>Entry:</strong> ${info.entry}</p>
    `;
  }
  scene.setProbe(state.distance, state.altitude);
}

function buildLayerControls() {
  const classes = classesInScenario();
  elements.layerToggles.innerHTML = classes
    .filter((className) => className !== "X")
    .map((className) => {
      const info = CLASS_INFO[className];
      const count = currentScenario().layers.filter((layer) => layer.cls === className).length;
      return `
        <label class="layer-row">
          <span class="layer-swatch" style="--class-color: ${info.color}"></span>
          <span><strong>${info.name}</strong><small>${count} ${count === 1 ? "volume" : "volumes"}</small></span>
          <input
            type="checkbox"
            data-class="${className}"
            aria-label="Show ${info.name}"
            ${state.visibleClasses.has(className) ? "checked" : ""}
          />
        </label>
      `;
    })
    .join("");

  elements.layerToggles.querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", () => {
      if (input.checked) state.visibleClasses.add(input.dataset.class);
      else state.visibleClasses.delete(input.dataset.class);
      scene.setVisibleClasses(state.visibleClasses);
    });
  });
}

function buildLegend() {
  const classes = classesInScenario().filter((className) => className !== "X");
  elements.sceneLegend.innerHTML = classes
    .map((className) => {
      const info = CLASS_INFO[className];
      return `<span><i style="--class-color: ${info.color}"></i>${info.name}</span>`;
    })
    .join("");
}

function updateBrief() {
  const scenario = currentScenario();
  elements.briefTitle.textContent = scenario.title;
  elements.briefNote.textContent = scenario.note;
  elements.scenarioFacts.innerHTML = scenario.facts
    .map((fact) => `<span><i data-lucide="check" aria-hidden="true"></i>${fact}</span>`)
    .join("");
}

function updateScenario(key) {
  state.scenarioKey = key;
  const scenario = currentScenario();
  elements.scenarioCode.textContent = scenario.code;
  elements.scenarioTitle.textContent = scenario.title;
  elements.scenarioNote.textContent = scenario.note;
  elements.distance.max = String(scenario.range);
  elements.altitude.max = String(scenario.altitudeMax);
  elements.distanceMax.textContent = `${scenario.range} NM`;
  elements.altitudeMax.textContent = formatAltitude(scenario.altitudeMax).replace(" MSL", "");
  elements.altitudeRuler.innerHTML = [
    scenario.altitudeMax,
    scenario.altitudeMax * 0.56,
    scenario.altitudeMax * 0.28,
    0,
  ]
    .map((altitude) => `<span>${formatCompactAltitude(Math.round(altitude / 100) * 100)}</span>`)
    .join("");

  if (state.distance > scenario.range) elements.distance.value = String(scenario.range * 0.55);
  if (state.altitude >= scenario.altitudeMax) {
    elements.altitude.value = String(Math.max(0, scenario.altitudeMax - 500));
  }

  document.querySelectorAll(".scenario-tab").forEach((button) => {
    const active = button.dataset.scenario === key;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-current", active ? "true" : "false");
  });

  buildLayerControls();
  buildLegend();
  updateBrief();
  scene.setScenario(scenario);
  scene.setVisibleClasses(state.visibleClasses);
  updateProbe();
  createChallenge();
  syncIcons();
}

function moveToRandomPoint() {
  const point = createChallengePoint(currentScenario());
  elements.distance.value = String(point.distance);
  elements.altitude.value = String(point.altitude);
  updateProbe();
}

function selectPanel(panelId) {
  document.querySelectorAll(".panel-tab").forEach((tab) => {
    const active = tab.dataset.panel === panelId;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".panel-view").forEach((panel) => {
    const active = panel.id === panelId;
    panel.classList.toggle("is-active", active);
    panel.hidden = !active;
  });
}

function createChallenge() {
  state.challenge = {
    ...createChallengePoint(currentScenario()),
    answered: false,
  };
  const { distance, altitude } = state.challenge;
  elements.challengePrompt.textContent = `${formatDistance(distance)} from the primary airport at ${formatAltitude(altitude)}.`;
  elements.answerFeedback.hidden = true;
  elements.nextChallenge.disabled = true;

  const answerClasses = ["A", "B", "C", "D", "E", "G", "X"];
  elements.answerGrid.innerHTML = answerClasses
    .map((className) => {
      const info = CLASS_INFO[className];
      return `
        <button type="button" data-answer="${className}" style="--class-color: ${info.color}">
          <span>${info.shortName}</span>${info.name}
        </button>
      `;
    })
    .join("");

  elements.answerGrid.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => answerChallenge(button.dataset.answer));
  });
}

function answerChallenge(answer) {
  if (state.challenge.answered) return;
  state.challenge.answered = true;
  state.score.attempted += 1;
  const correctClass = state.challenge.layer.cls;
  const correct = answer === correctClass;
  if (correct) state.score.correct += 1;
  elements.scoreValue.textContent = `${state.score.correct} / ${state.score.attempted}`;

  elements.answerGrid.querySelectorAll("button").forEach((button) => {
    button.disabled = true;
    if (button.dataset.answer === correctClass) button.classList.add("is-correct");
    else if (button.dataset.answer === answer) button.classList.add("is-wrong");
  });

  const layer = state.challenge.layer;
  const info = CLASS_INFO[correctClass];
  elements.answerFeedback.className = `answer-feedback ${correct ? "is-correct" : "is-wrong"}`;
  elements.answerFeedback.hidden = false;
  elements.answerFeedback.innerHTML = `
    <strong>${correct ? "Correct." : `This point is ${info.name}.`}</strong>
    <span>${layer.label}: ${formatCompactAltitude(layer.bottom)} to ${formatCompactAltitude(layer.top)}.</span>
  `;
  elements.nextChallenge.disabled = false;
  elements.distance.value = String(state.challenge.distance);
  elements.altitude.value = String(state.challenge.altitude);
  updateProbe();
}

function setView(view) {
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === view);
  });
  scene.setView(view);
}

function bindEvents() {
  document.querySelectorAll(".scenario-tab").forEach((button) => {
    button.addEventListener("click", () => updateScenario(button.dataset.scenario));
  });
  document.querySelectorAll(".panel-tab").forEach((button) => {
    button.addEventListener("click", () => selectPanel(button.dataset.panel));
  });
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });

  elements.distance.addEventListener("input", updateProbe);
  elements.altitude.addEventListener("input", updateProbe);
  elements.randomPoint.addEventListener("click", moveToRandomPoint);
  elements.showAllLayers.addEventListener("click", () => {
    classesInScenario().forEach((className) => state.visibleClasses.add(className));
    buildLayerControls();
    scene.setVisibleClasses(state.visibleClasses);
  });
  elements.showSlice.addEventListener("change", () => scene.setShowSlice(elements.showSlice.checked));
  elements.showLabels.addEventListener("change", () => scene.setShowLabels(elements.showLabels.checked));
  elements.showUnderlying.addEventListener("change", () =>
    scene.setShowUnderlying(elements.showUnderlying.checked),
  );
  elements.resetView.addEventListener("click", () => setView("perspective"));
  elements.nextChallenge.addEventListener("click", createChallenge);

  elements.helpButton.addEventListener("click", () => elements.helpDialog.showModal());
  elements.closeHelp.addEventListener("click", () => elements.helpDialog.close());
  elements.helpDialog.addEventListener("click", (event) => {
    if (event.target === elements.helpDialog) elements.helpDialog.close();
  });

  window.addEventListener("keydown", (event) => {
    if (event.target.matches("input, button, select, textarea") || elements.helpDialog.open) return;
    if (event.key === "1") setView("perspective");
    if (event.key === "2") setView("side");
    if (event.key === "3") setView("top");
    if (event.key.toLowerCase() === "r") setView("perspective");
  });
}

bindEvents();
updateScenario(state.scenarioKey);
syncIcons();
