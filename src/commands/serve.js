import path from 'node:path';
import { startServer } from '../lib/dashboard-server.js';
import { QaError } from '../lib/errors.js';
import { PKG_ROOT } from '../lib/package-info.js';
import { loadStore, resolveDataDir } from '../lib/store.js';

export async function runServe(positionals, flags, ctx) {
  const dataDir = resolveDataDir(flags, ctx.cwd);
  const store = loadStore(dataDir);
  if (!store.exists) {
    throw new QaError(`QA data directory not found: ${dataDir}. Run "qa init" or pass --data-dir.`, {
      code: 'data-dir-missing',
    });
  }
  const dashboardDir = path.join(PKG_ROOT, 'dashboard');
  const host = typeof flags.host === 'string' ? flags.host : '127.0.0.1';
  const port = flags.port !== undefined ? Number(flags.port) : 4317;
  const started = await startServer({
    dataDir,
    dashboardDir,
    projectRoot: path.dirname(dataDir),
    version: ctx.version,
    host,
    port,
  });

  if (!flags.quiet) {
    ctx.stdout.write(`QA dashboard listening on ${started.url}\n`);
    ctx.stdout.write(`  data: ${dataDir}\n`);
    ctx.stdout.write(
      `  api:  ${started.url}/api/overview · /api/requirements · /api/scenarios · /api/cases · /api/sets · /api/plans · /api/runs · /api/failures · /api/evidence · /api/risk · /api/gate · /api/validate\n`,
    );
    ctx.stdout.write('Press Ctrl+C to stop.\n');
  }

  await new Promise((resolve) => {
    const shutdown = () => {
      started.close().then(resolve, resolve);
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  });
  return 0;
}
