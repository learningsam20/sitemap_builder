import { Command } from 'commander';
import { SiteMapBuilder } from './builder.js';
import { startServer } from './server.js';
import { loadEnv } from './config/env.js';

const program = new Command();

program
  .name('sitemap-builder')
  .description('CUA Automation SiteMap Builder')
  .version('1.0.0');

program.command('crawl')
  .argument('<url>', 'Seed URL to crawl')
  .option('-m, --manual-login', 'Wait for manual login')
  .option('-c, --config <path>', 'Path to config.yaml')
  .option('--max-depth <n>', 'Max depth to crawl', parseInt)
  .option('--max-pages <n>', 'Max pages to crawl', parseInt)
  .option('--concurrency <n>', 'Playwright concurrency', parseInt)
  .option('--llm-provider <provider>', 'LLM Provider override')
  .action(async (url, options) => {
    console.log(`Starting crawl for ${url}`);
    const overrides: any = { seedUrl: url, crawl: {} };
    if (options.manualLogin) overrides.auth = { mode: 'manual' };
    if (options.maxDepth) overrides.crawl.maxDepth = options.maxDepth;
    if (options.maxPages) overrides.crawl.maxPages = options.maxPages;
    if (options.concurrency) overrides.crawl.concurrency = options.concurrency;
    
    try {
      const builder = new SiteMapBuilder({ configPath: options.config, overrides });
      const result = await builder.build();
      console.log(`Crawl ${result.crawlId} complete!`);
    } catch (e) {
      console.error(e);
      process.exit(1);
    }
  });

program.command('ui')
  .option('-p, --port <n>', 'Port to bind', parseInt)
  .action(async (options) => {
    const env = loadEnv();
    if (options.port) env.UI_PORT = options.port;
    await startServer(env);
  });

program.parse();
