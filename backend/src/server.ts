import { createApp } from './app.js';
import { loadConfig, type Config } from './config.js';

let config: Config;
try {
  config = loadConfig(process.env);
} catch (err) {
  console.error(`No se puede arrancar: ${(err as Error).message}`);
  process.exit(1);
}

const app = createApp({ config, db: undefined });
app.listen(config.port, () => {
  console.log(`API escuchando en http://localhost:${config.port}`);
});
