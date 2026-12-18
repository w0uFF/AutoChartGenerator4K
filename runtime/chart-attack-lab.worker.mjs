import { generateLayeredHoldCharts } from "./chart-layered-855.js?compat=attack-lab-1";
import { experimentalAttackCharts } from "./experimental-attack-alignment.mjs";

self.onmessage = ({ data }) => {
  try {
    const pcm = new Float32Array(data.pcm);
    const guide = data.guide ? new Float32Array(data.guide) : null;
    const stable = generateLayeredHoldCharts(pcm, data.rate, guide);
    self.postMessage({ charts: experimentalAttackCharts(stable, pcm, data.rate) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
