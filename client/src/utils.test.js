import test from 'node:test'
import assert from 'node:assert/strict'
import { isSubtaskDone, syncLinkedTaskStatuses } from './utils.js'

const parent = {
  id: 'parent', status: 'todo', subtasks: [
    { id: 'linked-row', linked_task_id: 'child', linked_task_status: 'todo', completed: false },
    { id: 'checklist-row', completed: true },
  ],
}
const child = { id: 'child', status: 'done' }

test('linked task completion and reopen sync into parent representation', () => {
  const completed = syncLinkedTaskStatuses([parent, child])
  assert.equal(isSubtaskDone(completed[0].subtasks[0]), true)
  assert.equal(isSubtaskDone(completed[0].subtasks[1]), true)

  const reopened = syncLinkedTaskStatuses([parent, { ...child, status: 'doing' }])
  assert.equal(reopened[0].subtasks[0].linked_task_status, 'doing')
  assert.equal(isSubtaskDone(reopened[0].subtasks[0]), false)
  assert.equal(reopened[0].subtasks[1].completed, true)
})

test('linked completion icon follows canonical status, not stale completed field', () => {
  assert.equal(isSubtaskDone({ linked_task_id: 'child', linked_task_status: 'done', completed: false }), true)
  assert.equal(isSubtaskDone({ linked_task_id: 'child', linked_task_status: 'blocked', completed: true }), false)
})
