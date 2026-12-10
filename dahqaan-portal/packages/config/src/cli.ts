// Usage: node dist/cli.js [path]. Exits 1 with every problem listed; used by CI and before deploys.
import { ConfigError, loadPortalConfig } from './load';

const path = process.argv[2] ?? '../../portal.config.yaml';
try {
  const config = loadPortalConfig(path);
  console.log(
    `${path} is valid: ${config.projects.length} projects, ${config.modules.length} modules.`,
  );
} catch (e) {
  console.error(e instanceof ConfigError ? e.message : e);
  process.exitCode = 1;
}
