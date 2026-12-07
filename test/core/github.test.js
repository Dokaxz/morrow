'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const gh = require('../../src/core/github');

const pr = (over = {}) => ({
  number: 7, title: 'TSF-12 split payments', url: 'https://github.com/acme/api/pull/7', isDraft: false,
  updatedAt: '2026-12-01T10:00:00Z', headRefName: 'feat/TSF-12-split', reviewDecision: null, mergeable: 'MERGEABLE',
  repository: { name: 'api', nameWithOwner: 'acme/api', owner: { login: 'acme' } },
  comments: { totalCount: 2 },
  commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
  ...over,
});

test('parsePulls reads your PRs and the ones that need your review, without repeats', () => {
  const json = { data: { viewer: { login: 'lucas' }, mine: { nodes: [pr()] }, review: { nodes: [pr({ number: 9 }), pr()] } } };
  const r = gh.parsePulls(json);
  assert.equal(r.login, 'lucas');
  assert.deepEqual(r.items.map(i => i.key).sort(), ['api#7', 'api#9']);
  assert.deepEqual(r.owners, ['acme']);
  assert.equal(r.warning, null);
});

test('statusText says what matters most (kept in Portuguese as data)', () => {
  const item = over => gh.parsePulls({ data: { mine: { nodes: [pr(over)] } } }).items[0];
  assert.equal(item({ isDraft: true }).status, 'rascunho');
  assert.equal(item({ mergeable: 'CONFLICTING' }).status, 'conflito');
  assert.equal(item({ commits: { nodes: [{ commit: { statusCheckRollup: { state: 'FAILURE' } } }] } }).status, 'CI falhou');
  assert.equal(item({ reviewDecision: 'APPROVED' }).status, 'aprovado');
});

test('sortPulls puts review requests first and drafts last', () => {
  const items = [
    { kind: 'mine', draft: true, updated: '3' },
    { kind: 'mine', review: 'APPROVED', updated: '2' },
    { kind: 'review', updated: '1' },
  ];
  assert.deepEqual(gh.sortPulls(items).map(i => i.kind + (i.draft ? '-draft' : '')), ['review', 'mine', 'mine-draft']);
});

test('issueKeyOf finds the issue key in the branch or title', () => {
  assert.equal(gh.issueKeyOf({ branch: 'feat/TSF-12-split', title: '' }, ['TSF-1', 'TSF-12']), 'TSF-12');
  assert.equal(gh.issueKeyOf({ branch: 'main', title: 'Nothing here' }, ['TSF-12']), null);
});

test('suggestOwners matches organizations by the area name', () => {
  assert.deepEqual(gh.suggestOwners(['boltenergy', 'lucasfbb'], 'Bolt'), ['boltenergy']);
});

// ---------- organizations that restrict OAuth apps and haven't approved Morrow ----------
const OAUTH_MSG = org => `Although you appear to have the correct authorization credentials, the \`${org}\` organization has enabled OAuth App access restrictions, meaning that data access to third-parties is limited.`;
const orgsJson = (nodes, errors) => ({ data: { viewer: { organizations: { nodes } } }, ...(errors ? { errors } : {}) });

test('parseOrgs lists the organizations and the ones where no private repo is visible', () => {
  const r = gh.parseOrgs(orgsJson([
    { login: 'acme', private: { totalCount: 4 } },
    { login: 'L-IA-TAX', private: { totalCount: 0 } },
    { login: 'public-club', private: { totalCount: 0 } },
    null,
  ]));
  assert.deepEqual(r.orgs, ['acme', 'L-IA-TAX', 'public-club']);
  assert.deepEqual(r.noPrivate, ['L-IA-TAX', 'public-club']);
  assert.deepEqual(r.blocked, []);
});

test('parseOrgs reads the OAuth restriction error by name or by path, and leaves SSO alone', () => {
  const nodes = [{ login: 'acme', private: { totalCount: 1 } }, { login: 'beta', private: null }, null];
  const r = gh.parseOrgs(orgsJson(nodes, [
    { type: 'FORBIDDEN', path: ['viewer', 'organizations', 'nodes', 2], message: OAUTH_MSG('L-IA-TAX') },
    { type: 'FORBIDDEN', path: ['viewer', 'organizations', 'nodes', 1, 'private'], message: 'Forbidden' },
    { type: 'FORBIDDEN', path: ['viewer', 'organizations', 'nodes', 0], message: 'Resource protected by organization SAML enforcement.' },
  ]));
  assert.deepEqual(r.blocked, ['beta', 'L-IA-TAX']);
});

test('parsePulls tells an OAuth restriction apart from SSO', () => {
  const blocked = gh.parsePulls({ data: { mine: { nodes: [] } }, errors: [{ type: 'FORBIDDEN', message: OAUTH_MSG('Bolt-Energy') }] });
  assert.deepEqual(blocked.blocked, ['Bolt-Energy']);
  assert.equal(blocked.warning, null);
  const sso = gh.parsePulls({ data: { mine: { nodes: [null] } }, errors: [{ type: 'FORBIDDEN', message: 'Resource protected by organization SAML enforcement.' }] });
  assert.deepEqual(sso.blocked, []);
  assert.match(sso.warning, /SSO/);
});

test('blockedOwners: what GitHub reported, plus ticked organizations with no PR and no private repo', () => {
  const pulls = gh.parsePulls({ data: { mine: { nodes: [pr()] } } }); // a PR from acme
  const orgs = gh.parseOrgs(orgsJson([
    { login: 'acme', private: { totalCount: 0 } },
    { login: 'L-IA-TAX', private: { totalCount: 0 } },
    { login: 'public-club', private: { totalCount: 0 } },
    { login: 'vexa', private: { totalCount: 3 } },
  ]));
  // nothing ticked: only what GitHub reported (no guessing across every organization)
  assert.deepEqual(gh.blockedOwners(pulls, orgs, []), []);
  assert.deepEqual(gh.blockedOwners(pulls, { ...orgs, blocked: ['Bolt-Energy'] }, []), ['Bolt-Energy']);
  // ticked for the area: no PR and no private repo visible -> blocked; acme has a PR, vexa has private repos
  assert.deepEqual(gh.blockedOwners(pulls, orgs, ['acme', 'l-ia-tax', 'vexa']), ['l-ia-tax']);
  // ticked organizations hide what GitHub reported for other areas
  assert.deepEqual(gh.blockedOwners(pulls, { ...orgs, blocked: ['Bolt-Energy'] }, ['vexa']), []);
});

test('accessUrl and accessWarning point to the Morrow app page on GitHub', () => {
  assert.equal(gh.accessUrl('Ov23lio2wPqExblivbF3'), 'https://github.com/settings/connections/applications/Ov23lio2wPqExblivbF3');
  assert.equal(gh.accessWarning([]), null);
  assert.match(gh.accessWarning(['L-IA-TAX']), /L-IA-TAX/);
  assert.match(gh.accessWarning(['a', 'b']), /a, b/);
});

test('oauthRestricted: the REST 403 an organization gives when it has not approved Morrow', () => {
  const msg = 'Although you appear to have the correct authorization credentials, the `L-IA-TAX` organization has enabled OAuth App access restrictions, meaning that data access to third-parties is limited.';
  assert.equal(gh.oauthRestricted({ status: 403, json: { message: msg } }), true);
  assert.equal(gh.oauthRestricted({ status: 403, json: { message: 'Resource not accessible by integration' } }), false);
  assert.equal(gh.oauthRestricted({ status: 404, json: { message: 'Not Found' } }), false);
  assert.equal(gh.oauthRestricted({ status: 200, json: { state: 'active' } }), false);
  assert.equal(gh.oauthRestricted(null), false);
});

const issue = (over = {}) => ({
  number: 12, title: 'Board on the Today screen', url: 'https://github.com/acme/api/issues/12', state: 'OPEN',
  closedAt: null, updatedAt: '2026-12-02T10:00:00Z',
  repository: { name: 'api', nameWithOwner: 'acme/api', owner: { login: 'acme' } },
  assignees: { nodes: [] }, labels: { nodes: [] }, closedByPullRequestsReferences: { totalCount: 0 },
  ...over,
});

test('normRepo accepts owner/name or the repository link, and refuses the rest', () => {
  assert.equal(gh.normRepo('lucasfbb/morrow'), 'lucasfbb/morrow');
  assert.equal(gh.normRepo(' https://github.com/lucasfbb/morrow.git '), 'lucasfbb/morrow');
  assert.equal(gh.normRepo('https://github.com/lucasfbb/morrow/issues/3'), 'lucasfbb/morrow');
  assert.equal(gh.normRepo('git@github.com:acme/api.git'), 'acme/api');
  assert.equal(gh.normRepo('morrow'), null);
  assert.equal(gh.normRepo('a/b/c'), null);
  assert.equal(gh.normRepo(''), null);
});

test('issueStage: closed is done; a linked PR or a doing label is doing; the rest, even if yours, is to do', () => {
  assert.equal(gh.issueStage(issue({ state: 'CLOSED' }), 'lucas'), 'done');
  assert.equal(gh.issueStage(issue(), 'lucas'), 'todo');
  assert.equal(gh.issueStage(issue({ closedByPullRequestsReferences: { totalCount: 1 } }), 'lucas'), 'doing');
  assert.equal(gh.issueStage(issue({ labels: { nodes: [{ name: 'In Progress' }] } }), 'lucas'), 'doing');
  assert.equal(gh.issueStage(issue({ labels: { nodes: [{ name: 'bug' }] } }), 'lucas'), 'todo');
  assert.equal(gh.issueStage(issue({ assignees: { nodes: [{ login: 'Lucas' }] } }), 'lucas'), 'todo');
  assert.equal(gh.issueStage(issue({ assignees: { nodes: [{ login: 'ana' }] } }), 'lucas'), 'todo');
});

test('parseIssues joins the searches without repeats and keeps what the board shows', () => {
  const json = { data: { viewer: { login: 'lucas' },
    open: { issueCount: 2, nodes: [issue(), issue({ number: 13, labels: { nodes: [{ name: 'wip' }, { name: 'ui' }] } })] },
    closed: { nodes: [issue({ number: 9, state: 'CLOSED', closedAt: '2026-12-01T09:00:00Z' }), issue()] } } };
  const r = gh.parseIssues(json, ['open', 'closed']);
  assert.equal(r.login, 'lucas');
  assert.deepEqual(r.items.map(i => i.key), ['api#12', 'api#13', 'api#9']);
  assert.deepEqual(r.items.map(i => i.stage), ['todo', 'doing', 'done']);
  const i13 = r.items[1];
  assert.equal(i13.kind, 'issue');
  assert.equal(i13.repo, 'acme/api');
  assert.deepEqual(i13.labels, ['wip', 'ui']);
  assert.equal(r.items[2].status, 'fechada');
});

test('boardVars searches the open and the closed issues of every repo', () => {
  const v = gh.boardVars(['acme/api', 'acme/web']);
  assert.equal(v.open, 'repo:acme/api repo:acme/web is:issue is:open sort:updated-desc');
  assert.match(v.closed, /is:closed/);
});

test('issueMoves: what to do on GitHub to put an issue in each column', () => {
  const it = (stage, labels = []) => ({ stage, labels });
  assert.deepEqual(gh.issueMoves(it('todo'), 'done'), [{ op: 'close' }]);
  assert.deepEqual(gh.issueMoves(it('done'), 'done'), []);
  assert.deepEqual(gh.issueMoves(it('todo'), 'doing'), [{ op: 'label' }]);
  assert.deepEqual(gh.issueMoves(it('doing', ['bug', 'In Progress']), 'doing'), []);
  assert.deepEqual(gh.issueMoves(it('doing', ['bug', 'In Progress', 'wip']), 'todo'), [{ op: 'unlabel', name: 'In Progress' }, { op: 'unlabel', name: 'wip' }]);
  assert.deepEqual(gh.issueMoves(it('done', ['wip']), 'todo'), [{ op: 'reopen' }, { op: 'unlabel', name: 'wip' }]);
  assert.deepEqual(gh.issueMoves(it('done'), 'doing'), [{ op: 'reopen' }, { op: 'label' }]);
});

test('doingLabelOf reuses the repo label for work in progress, if there is one', () => {
  assert.equal(gh.doingLabelOf(['bug', 'Status: In Progress', 'docs']), 'Status: In Progress');
  assert.equal(gh.doingLabelOf(['bug', 'docs']), null);
  assert.equal(gh.DOING_LABEL_NEW, 'in progress');
});

test('movedIssue: the card after the move; an open PR keeps it in Doing', () => {
  const base = { key: 'api#3', stage: 'doing', labels: ['bug', 'wip'], prs: 0, closed: null };
  const done = gh.movedIssue(base, 'done');
  assert.equal(done.stage, 'done');
  assert.equal(done.status, 'fechada');
  assert.ok(done.closed);
  assert.deepEqual(gh.movedIssue(base, 'todo').labels, ['bug']);
  assert.equal(gh.movedIssue(base, 'todo').stage, 'todo');
  assert.equal(gh.movedIssue({ ...base, prs: 1 }, 'todo').stage, 'doing');
  const doing = gh.movedIssue({ ...base, stage: 'todo', labels: ['bug'] }, 'doing', 'in progress');
  assert.deepEqual(doing.labels, ['bug', 'in progress']);
  assert.equal(doing.stage, 'doing');
  assert.equal(doing.closed, null);
});
