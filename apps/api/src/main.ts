import { criarApp } from './app.js';
import { carregarConfig } from './config/config.js';

const config = carregarConfig();
const app = await criarApp(config);
await app.listen(config.PORT);
