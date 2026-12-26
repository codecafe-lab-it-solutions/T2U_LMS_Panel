import test from 'node:test';
import assert from 'node:assert/strict';
import { isCourseFinished } from '../../server/src/lib/certificates.js';

const enrollment = (ids: string[], completion_status = 'in_progress') => ({
  completion_status,
  course: { modules: ids.map(id => ({ lessons: [{ id }] })) },
});

test('a course is finished only when every lesson is completed', () => {
  assert.equal(isCourseFinished(enrollment(['a', 'b']), new Set(['a'])), false);
  assert.equal(isCourseFinished(enrollment(['a', 'b']), new Set(['a', 'x'])), false);
  assert.equal(isCourseFinished(enrollment(['a', 'b']), new Set(['a', 'b'])), true);
  assert.equal(isCourseFinished(enrollment([]), new Set()), false);
  assert.equal(isCourseFinished(enrollment(['a'], 'completed'), new Set()), true);
});
