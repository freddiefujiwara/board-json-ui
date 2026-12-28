import assert from 'node:assert/strict';
import { parseBoard } from 'board-json';

export function verifyBoard(raw, appointments) {
  const parsed = JSON.parse(raw);
  // Do not fix, normalize or rebuild the model's output before validating it.
  parseBoard(raw);
  assert.equal(parsed.schema, 1);
  assert.equal(parsed.demo, true);
  assert.equal(parsed.orientation, 'landscape');
  assert.deepEqual(Object.keys(parsed).sort(), ['demo', 'objects', 'orientation', 'schema']);
  const objects = parsed.objects;
  const expected = appointments.length
    ? appointments.map(a => [a.time, a.name, a.service].join(' | '))
    : ['No appointments'];
  assert.equal(objects.length, expected.length + 1, 'one title and exactly one object per row');
  assert.equal(objects[0].text, 'Appointments', 'title');
  assert.equal(objects[0].id, 'title');
  assert.deepEqual([objects[0].x, objects[0].y, objects[0].w, objects[0].h], [60, 50, 1080, 40]);
  objects.forEach((o, i) => {
    assert.equal(o.type, 'text');
    assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.w) && Number.isFinite(o.h));
    assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= 1200 && o.y + o.h <= 675, 'object bounds');
    if (i === 0) return;
    assert.equal(o.id, 'row' + i);
    assert.equal(o.text, expected[i - 1], 'row exact content and order');
    assert.deepEqual([o.x, o.y, o.w, o.h], [60, 140 + 65 * (i-1), 1080, 32], 'row placement');
    const prev = objects[i - 1];
    assert.ok(prev.y + prev.h <= o.y, 'rows do not overlap');
  });
  return parsed;
}
