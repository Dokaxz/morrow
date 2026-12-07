'use strict';
// Jira subtasks under their story or task in the issue lists. Pure, so it can be tested alone.
// items come already sorted; a group takes the place of its first item in that order.
// Each group: { key, head, parent, children, done, total }
//   head     the story/task itself when it is yours (an issue of the list), else null
//   parent   what Jira says about the story/task (from a subtask), when head is null
//   children your subtasks of it, in the list's order
//   done/total how many of all its subtasks are done (0/0 when Jira didn't say)
function groupIssues(items) {
  const groups = new Map();
  for (const i of items) {
    const under = i.subtask && i.parent && i.parent.key ? i.parent.key : null;
    const gk = `${i.conn || ''}|${under || i.key}`;
    let g = groups.get(gk);
    if (!g) { g = { key: under || i.key, head: null, parent: null, children: [] }; groups.set(gk, g); }
    if (under) { g.children.push(i); if (!g.parent || (!g.parent.subtasks && i.parent.subtasks)) g.parent = i.parent; } else g.head = i;
  }
  return [...groups.values()].map(g => {
    const subs = (g.head && g.head.subtasks && g.head.subtasks.length ? g.head.subtasks : g.parent && g.parent.subtasks) || [];
    return { ...g, total: subs.length, done: subs.filter(s => s.stage === 'done').length };
  });
}

module.exports = { groupIssues };
