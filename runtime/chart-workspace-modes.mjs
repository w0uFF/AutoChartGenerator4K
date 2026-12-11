export const MANIA = "pulsefour";
export const HERO = "wuffhero";
export const VR = "kibble-run";
export const RUN = "wuffrun";
export const WORKSPACE_MODES = Object.freeze([
  { id: MANIA, label: "WuffMania", detail: "4-key rhythm" },
  { id: HERO, label: "WuffHero", detail: "Strum 4K / 5K" },
  { id: VR, label: "WuffbeatVR", detail: "Two-paw VR" },
  { id: RUN, label: "WuffRun", detail: "Rhythm platformer · Auto only" }
]);
export const MANIA_MAP_ONLY = "osu!mania maps (.osu / .osz) and WuffBeat .pfmap files can only be imported into WuffMania.";
export const gameMode = value => WORKSPACE_MODES.some(mode => mode.id === value) ? value : MANIA;
export const gameModeLabel = value => WORKSPACE_MODES.find(mode => mode.id === gameMode(value)).label;
export const canImportChart = value => gameMode(value) === MANIA;
export const canEditChart = value => value !== RUN && WORKSPACE_MODES.some(mode=>mode.id===value);

export function trackSupportsMode(track, target) {
  if (!track) return false;
  const mode = gameMode(target);
  if (track.source === "osu" || track.source === "native" || track.source === "studio") return mode === MANIA;
  if(mode===RUN)return track.official===true||(track.chartTarget===RUN&&["easy","normal","hard","expert"].every(level=>Array.isArray(track.runCharts?.[level]?.obstacles)));
  return track.official === true || (track.chartTarget ?? MANIA) === mode;
}

export function targetHelp(target) {
  if(target===RUN)return "Generate obstacle courses from audio for WuffRun Free Play. The manual editor is not supported.";
  const name=gameModeLabel(target);
  return `Generate charts from audio or use the experimental editor. Charts are saved in your ${name} library.`;
}

export function chartTargets(values) {
  const given = Array.isArray(values) ? values : [values];
  return [...new Set(given.filter(value => WORKSPACE_MODES.some(mode => value === mode.id)))];
}
export const readChartTargets = fieldset => chartTargets([...fieldset.querySelectorAll("input:checked:not(:disabled)")].map(input => input.value));

export function chartTargetPicker(id, selected, { multiple = false } = {}) {
  const targets = chartTargets(selected);
  if (!targets.length) targets.push(MANIA);
  return `<fieldset class="chart-workspace-mode" id="${id}" aria-describedby="${id}Help">
    <legend>${multiple ? "Game modes" : "Game mode"}</legend>
    <div class="chart-workspace-mode-grid">${WORKSPACE_MODES.map(({id:mode,label,detail}) => `<label class="chart-workspace-card">
      <input type="${multiple ? "checkbox" : "radio"}" name="${id}" value="${mode}"${targets.includes(mode) ? " checked" : ""}>
      <span class="chart-workspace-label"><strong>${label}</strong><small>${detail}</small></span>
    </label>`).join("")}</div>
    <p class="chart-workspace-help" id="${id}Help" aria-live="polite">${multiple ? "Choose one or more modes. Each chart set is generated and saved separately." : targetHelp(targets[0])}</p>
  </fieldset>`;
}
