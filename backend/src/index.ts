import { createApp } from './app.js';
import { config } from './config.js';
import { logError } from './log.js';

createApp().listen(config.port, (error?: Error) => {
  if (error) {
    logError('start', error);
    process.exit(1);
  }
  console.log(`SolScope API em http://localhost:${config.port}`);
});
