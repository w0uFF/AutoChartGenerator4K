import assert from "node:assert/strict";
import test from "node:test";
import {formatJudgmentCount, resultWithChartNotes} from "./result-lab-840.mjs";
import {captureHistoryResult} from "./history-results-856.mjs";

const counts = {Marvelous: 200, Perfect: 100, Great: 10, Good: 0, Bad: 0, Miss: 25};
const finished = {score: 900000, maxCombo: 120, accuracy: 95, counts};

test("uses each player's full chart rather than the number of registered hits", () => {
  const hard = resultWithChartNotes(finished, 333, true);
  const expert = resultWithChartNotes(finished, 330, true);
  assert.equal(formatJudgmentCount(hard, "Marvelous"), "200 (60.1%)");
  assert.equal(formatJudgmentCount(expert, "Marvelous"), "200 (60.6%)");
  assert.equal(formatJudgmentCount(hard, "Good"), "0 (0%)");
  assert.equal(formatJudgmentCount(hard, "Miss"), "23 (6.9%)");
});
test("failed attempts preserve actual note misses without treating unplayed notes as misses", () => {
  const aborted = {...finished, total: 400, noteMisses: 20};
  assert.equal(formatJudgmentCount(aborted, "Miss"), "20 (5%)");
  assert.equal(formatJudgmentCount(aborted, "Marvelous"), "200 (50%)");
  assert.equal(formatJudgmentCount(resultWithChartNotes(finished, 400, false), "Miss"), "25");
});
test("legacy entries without chart totals remain legible and never invent a percentage", () => {
  assert.equal(formatJudgmentCount(finished, "Marvelous"), "200");
  assert.equal(formatJudgmentCount({counts: {}}, "Marvelous"), "—");
  assert.equal(formatJudgmentCount({...finished, total: 100}, "Marvelous"), "200");
  const invalid = resultWithChartNotes(finished, 800, true);
  assert.equal(formatJudgmentCount(invalid, "Miss"), "25");
});
test("history archives preserve denominators and separate chart misses from empty presses", () => {
  const result = resultWithChartNotes(finished, 333, true);
  const archived = captureHistoryResult(0,[{seat:0,name:"Player",state:"finished",result}],null);
  assert.equal(archived.players[0].result.counts.Miss, 25);
  assert.equal(formatJudgmentCount(archived.players[0].result, "Miss"), "23 (6.9%)");
  assert.equal(formatJudgmentCount(archived.players[0].result, "Marvelous"), "200 (60.1%)");
});
