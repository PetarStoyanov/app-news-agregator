import { app } from './app';
import { env } from './config/env';
import { startScheduler } from './scheduler/cron';

// Start the HTTP server. Env is validated on import of ./config/env (fail-fast).
const server = app.listen(env.port, () => {
  console.log(`[server] listening on http://localhost:${env.port}`);
  console.log(`[server] CORS origin: ${env.corsOrigin}`);
});

// Start the background fetch scheduler (node-cron, FETCH_INTERVAL_MINUTES). Tests
// import ./app (via createApp()), never ./index, so this only runs when the
// process is launched as the real entrypoint — never during the test suite.
startScheduler();

// Graceful shutdown.
function shutdown(signal: string): void {
  console.log(`[server] received ${signal}, shutting down`);
  server.close(() => process.exit(0));
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
