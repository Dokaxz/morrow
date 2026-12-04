import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpConnection, isToolAuthError } from '../../src/integrations/mcp-connection.js';

const ATLASSIAN_401 = '{"error":true,"message":"Authentication failed: {\\"code\\":401,\\"message\\":\\"Unauthorized\\"}","statusCode":401}';
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });

test('isToolAuthError spots a sign-in turned down inside a normal reply, not other failures', () => {
  assert.equal(isToolAuthError(ATLASSIAN_401), true);
  assert.equal(isToolAuthError('invalid_token'), true);
  assert.equal(isToolAuthError('Issue PROJ-401 not found'), false);
  assert.equal(isToolAuthError('{"statusCode":404}'), false);
  assert.equal(isToolAuthError(''), false);
});

test('a tool answering 401 with no way to renew asks to sign in again and forgets the access', async () => {
  const testAuth = { server: 'http://127.0.0.1:9/mcp', tokens: { access_token: 'a' } }; // no refresh token
  const conn = createMcpConnection({ service: 'Jira', servers: [testAuth.server], store: null, openExternal: () => assert.fail('no browser'), testAuth });
  const client = { callTool: async () => reply(ATLASSIAN_401, true) };
  await assert.rejects(conn.call(client, 'searchJiraIssuesUsingJql'), e => e.needsLogin === true && /Jira/.test(e.message));
  assert.equal(conn.hasTokens(), false);
});

test('other tool errors go up as they are and keep the access', async () => {
  const testAuth = { server: 'http://127.0.0.1:9/mcp', tokens: { access_token: 'a' } };
  const conn = createMcpConnection({ service: 'Jira', servers: [testAuth.server], store: null, openExternal: () => {}, testAuth });
  await assert.rejects(conn.call({ callTool: async () => reply('JQL error', true) }, 'x'), /JQL error/);
  assert.equal(conn.hasTokens(), true);
  assert.equal(await conn.call({ callTool: async () => reply('ok') }, 'x'), 'ok');
});
