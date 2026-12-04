// S: the shared state of the window (folder, open note, mode, areas, reminders…)

// ---------------------------------------------------------------- estado
export const S = {
  root: null,
  tree: [],
  file: null,
  eol: '\n',
  saved: '',
  dirty: false,
  mode: 'edit',
  expanded: new Set(),
  memory: new Map(),
  config: {},
};
