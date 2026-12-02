import { config } from './config.js';
import { open } from './db.js';
import { createApp } from './app.js';

const db = open(config.dbPath);
const server = createApp(db, config);
server.listen(config.port, () =>
  console.log(`linkbox ${config.version} (${config.env}) on :${config.port}, db ${config.dbPath}`));

let shuttingDown = false;
process.once('SIGTERM', () => {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close((error) => {
    if (error) {
      console.error('Error while shutting down the HTTP server:', error);
      process.exitCode = 1;
    }
    db.close();
  });
});
