import test from 'node:test';
import assert from 'node:assert/strict';
import { buildKpiPanel, buildComparison, buildTimeSeries, buildNumericTable, buildProcess, buildGantt } from 'board-json-ui';
import { validateBoard } from 'board-json';

test('package exports all six implemented builders', () => {
  for (const build of [buildKpiPanel,buildComparison,buildTimeSeries,buildNumericTable,buildProcess,buildGantt]) assert.equal(typeof build,'function');
});
test('package produces a valid weather KPI from supplied inputs', () => {
  const [board]=buildKpiPanel({title:'Sample weather',primary:{label:'Temperature',value:18,unit:'℃',icon:'sun'},secondary:[{label:'Rain chance',value:10,unit:'%'}]});
  assert.equal(board.schema,1);
  assert.equal(board.objects.find(x=>x.id==='primary-value').text,'18℃');
  assert.equal(board.objects.find(x=>x.id==='secondary-0-value').text,'10%');
  validateBoard(board);
});
