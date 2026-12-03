// Integrações do processo principal (Granola, Jira, Linear, GitHub, Sentry, Datadog e a IA com o ChatGPT),
// com o SDK do MCP embutido. Empacotado por build.mjs em dist/integrations.js.
export { createGranola } from './granola.js';
export { createIssues } from './issues.js';
export { createAI } from './ai.js';
export { createClaudeSessions } from './claude-sessions.js';
