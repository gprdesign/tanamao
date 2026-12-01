const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const helper = src.match(/  function weekTasks\(items,\{date,completed,unplanned=false\}=\{\}\)\{[^\n]+\}/)?.[0];
assert.ok(helper, 'weekTasks helper must be present');
const weekTasks = vm.runInNewContext(`${helper}\nweekTasks`);

const entries = [
  { id: 'ordinary', executionDate: '2026-12-02', completedAt: null },
  { id: 'recurring', executionDate: '2026-12-02', completedAt: null, recurrence: { frequency: 'weekly' } },
  { id: 'reminder-tag', executionDate: '2026-12-02', completedAt: null, tagName: 'LEMBRETE' },
  { id: 'other-date', executionDate: '2026-12-03', completedAt: null, tagName: 'LEMBRETES' },
  { id: 'deleted', executionDate: '2026-12-02', completedAt: null, recurrence: { frequency: 'daily' }, deletedAt: '2026-12-01T12:00:00Z' },
  { id: 'done-recurring', executionDate: '2026-12-02', completedAt: '2026-12-01T12:00:00Z', recurrence: { frequency: 'weekly' } },
  { id: 'done-reminder', executionDate: '2026-12-02', completedAt: '2026-12-01T12:00:00Z', tagName: 'LEMBRETE' },
  { id: 'unplanned-recurring', executionDate: null, completedAt: null, recurrence: { frequency: 'weekly' } },
  { id: 'unplanned-reminder', executionDate: null, completedAt: null, tagName: 'LEMBRETES' },
];
const ids = list => Array.from(list, task => task.id).sort();

test('week grid and day dialog include dated recurring and LEMBRETE tasks', () => {
  const expected = ['ordinary', 'recurring', 'reminder-tag'];
  assert.deepEqual(ids(weekTasks(entries, { date: '2026-12-02', completed: false })), expected);
  assert.deepEqual(ids(weekTasks(entries, { date: '2026-12-02' })), [
    'done-recurring', 'done-reminder', 'ordinary', 'recurring', 'reminder-tag'
  ]);
});

test('week completed list includes completed recurring and reminder-tagged tasks', () => {
  assert.deepEqual(ids(weekTasks(entries, { completed: true })), ['done-recurring', 'done-reminder']);
});

test('week planning list includes unplanned recurring and reminder-tagged tasks', () => {
  assert.deepEqual(ids(weekTasks(entries, { completed: false, unplanned: true })), ['unplanned-recurring', 'unplanned-reminder']);
});

test('dated filter excludes other dates and deleted tasks without classifying reminders', () => {
  const result = ids(weekTasks(entries, { date: '2026-12-02' }));
  assert.equal(result.includes('other-date'), false);
  assert.equal(result.includes('deleted'), false);
  assert.equal(result.includes('recurring'), true);
  assert.equal(result.includes('reminder-tag'), true);
});

test('Semana renderers use the inclusive selector while Kanban keeps reminder exclusion', () => {
  const between = (start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
  const taskRenderer = between('  function renderTasks() {', '  function renderPlannerUpcomingIncome() {');
  const panelRenderer = between('  function renderPlannerPanels() {', '  function renderPlannerUpcomingIncome() {');
  const dayRenderer = between('  function renderDayDialog() {', '  function renderDialogLists() {');
  assert.match(taskRenderer, /weekTasks\(all,\{completed:false\}\)/);
  assert.match(taskRenderer, /weekTasks\(open,\{date\}\)/);
  assert.match(taskRenderer, /cell\.tasks\.filter\(isReminderTask\).*googleTasks.*cell\.tasks\.filter\(task=>!isReminderTask\(task\)\)/);
  assert.match(panelRenderer, /weekTasks\(all,\{completed:false,unplanned:true\}\)/);
  assert.match(panelRenderer, /weekTasks\(all,\{completed:true\}\)/);
  assert.match(dayRenderer, /weekTasks\(all,\{date:activeDayDate\}\)/);
  assert.match(dayRenderer, /open\.filter\(isReminderTask\).*googleDayTasks.*open\.filter\(task=>!isReminderTask\(task\)\)/);
  assert.match(src, /function openTasks\(page='tasks'\) \{ return visibleTasks\(page\)\.filter\(task=>!task\.completedAt&&!isReminderTask\(task\)\); \}/);
});


test('Google Tasks appear once in planner when unlinked and dated, with local links deduplicated', () => {
  const visible = src.match(/  function googleTaskPlannerVisible\(item,localTasks=tasks\)\{[^\n]+\}/)?.[0];
  const forDate = src.match(/  function googleTasksForDate\(date,localTasks=tasks,cache=googleTasksCache\)\{[^\n]+\}/)?.[0];
  assert.ok(visible, 'planner visibility filter must be present');
  assert.ok(forDate, 'date selector must be present');
  const filter = vm.runInNewContext(`${visible}\n${forDate}\ngoogleTasksForDate`, {
    googleTaskDate: item => String(item?.due || '').slice(0, 10),
    taskIdFromGoogleTask: item => String(item?.notes || '').match(/TNM-REMINDER-ID:([^\n]+)/)?.[1] || '',
    googleTaskMappedIds: id => id === 'mapped-local' ? ['mapped-google'] : [],
    isDateKey: date => /^\d{4}-\d{2}-\d{2}$/.test(date),
  });
  const local = [{ id: 'source-local', executionDate: '2026-12-02' }, { id: 'mapped-local', executionDate: '2026-12-02' }, { id: 'deleted-local', deletedAt: '2026-11-30' }];
  const cache = [
    { id: 'standalone', title: 'Zeta', due: '2026-12-02T00:00:00.000Z' },
    { id: 'marked-google', title: 'Marked duplicate', due: '2026-12-02T00:00:00.000Z', notes: 'TNM-REMINDER-ID:source-local' },
    { id: 'mapped-google', title: 'Mapped duplicate', due: '2026-12-02T00:00:00.000Z' },
    { id: 'other-date', title: 'Later', due: '2026-12-03T00:00:00.000Z' },
    { id: 'no-date', title: 'No date' },
    { id: 'completed', title: 'Done', due: '2026-12-02T00:00:00.000Z', status: 'completed' },
    { id: 'hidden', title: 'Hidden', due: '2026-12-02T00:00:00.000Z', hidden: true },
  ];
  assert.deepEqual(Array.from(filter('2026-12-02', local, cache), item => item.id), ['standalone']);
});

test('planner Google cards reuse existing detail/action handlers without drag controls', () => {
  assert.match(src, /function plannerGoogleTaskCard\(/);
  const card = src.slice(src.indexOf('  function plannerGoogleTaskCard('), src.indexOf('  function refreshGoogleTaskViews('));
  assert.match(card, /data-google-task-id/);
  assert.match(card, /data-google-task-done/);
  assert.match(card, /data-google-task-edit/);
  assert.match(card, /data-google-task-delete/);
  assert.doesNotMatch(card, /draggable="true"|data-reminder-handle/);
  const grid = src.slice(src.indexOf('  function renderTasks() {'), src.indexOf('  function renderPlannerUpcomingIncome() {'));
  const dialog = src.slice(src.indexOf('  function renderDayDialog() {'), src.indexOf('  function renderDialogLists() {'));
  assert.match(grid, /googleTasksForDate\(date\)/);
  assert.match(dialog, /googleTasksForDate\(activeDayDate\)/);
  assert.match(src, /\$\('weekGrid'\)\.addEventListener\('click',event=>\{if\(handleReminderMenuAction\(event\)\)return;handleGoogleTaskDone\(event\);\}\)/);
  assert.match(src, /\$\('dayDialogList'\)\.addEventListener\('click',event=>\{if\(handleReminderMenuAction\(event\)\)return;handleGoogleTaskDone\(event\);\}\)/);
});
