// Starts the TOWEL PRO server: `npm run server`. At the factory it runs as a Windows service.
// It brings the tables up to date first, so an update only needs the new files and a restart.
import { loadConfig } from './config.js';
import { makePool } from './db.js';
import { migrate } from './migrate.js';
import { buildApp } from './app.js';

// Shift hours are read on the factory's clock, whatever the PC's time zone is set to.
process.env.TZ = 'Asia/Kolkata';
const cfg = loadConfig();
const pool = makePool(cfg.databaseUrl);
await migrate(pool, (m) => console.log(m));
const app = await buildApp({ pool, cfg, logger: { level: 'info' } });
await app.listen({ host: cfg.host, port: cfg.port });

const stop = async () => { await app.close(); await pool.end(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
