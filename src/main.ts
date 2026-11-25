import { parseConfig } from './platform/config';
import { log } from './platform/logger';
const config = parseConfig({}, log);
document.documentElement.dataset.quality = String(config.pixelRatio);
