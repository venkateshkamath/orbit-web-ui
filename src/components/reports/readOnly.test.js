import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { presentReport } from '../../../server/reportsQuery.js';

// Load the real JSX components without a browser, a listening port or a live backend.
let vite, AdminAuthContext, ReportDetailDrawer, Reports, RequireModeration;
test.before(async () => {
  vite = await createServer({
    configFile: false,
    esbuild: { jsx: 'automatic' },
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  ({ AdminAuthContext } = await vite.ssrLoadModule('/src/auth/adminAuthContext.js'));
  ({ RequireModeration } = await vite.ssrLoadModule('/src/auth/AdminAuth.jsx'));
  ({ default: ReportDetailDrawer } = await vite.ssrLoadModule('/src/components/reports/ReportDetailDrawer.jsx'));
  ({ default: Reports } = await vite.ssrLoadModule('/src/components/reports/Reports.jsx'));
});
test.after(() => vite?.close());

const report = presentReport({
  id: 'demo', target_type: 'message', target_id: 'message', report_type: 'spam',
  status: 'pending', reporter: { name: 'Demo reporter' }, screenshot: 'a'.repeat(64),
  snapshot: { content: 'Demo message', sender: { id: 'user' } },
});

function render(child, capabilities = {}) {
  return renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(AdminAuthContext.Provider, { value: { capabilities } }, child)),
  );
}

test('the read-only drawer shows status, evidence and activity without mounting action panels', () => {
  const html = render(createElement(ReportDetailDrawer, { report }));
  assert.doesNotMatch(html, /Demo message/);
  for (const text of ['Message text and chat attachments are private', 'Demo reporter', 'View screenshot', 'Pending', 'rp-tab-activity']) {
    assert.ok(html.includes(text), text);
  }
  assert.doesNotMatch(html, /rp-tab-actions|rp-panel-actions|Start review|Loading the account/);
});

test('status controls and moderation panels can be enabled separately', () => {
  const drawer = createElement(ReportDetailDrawer, { report });
  const status = render(drawer, { reportStatusUpdates: true });
  assert.match(status, /Start review/);
  assert.doesNotMatch(status, /rp-panel-actions/);
  const moderation = render(drawer, { moderation: true });
  assert.match(moderation, /rp-panel-actions/);
  assert.doesNotMatch(moderation, /Start review/);
});

test('the banned users link and route are both guarded', () => {
  const page = createElement(Reports);
  const route = createElement(RequireModeration, null, 'Private panel');
  assert.match(render(page), /Read-only/);
  assert.doesNotMatch(render(page), /banned-users/);
  assert.doesNotMatch(render(route), /Private panel/);
  assert.match(render(page, { moderation: true }), /banned-users/);
  assert.match(render(route, { moderation: true }), /Private panel/);
});
