import { open } from '../lib/gift.js';
import store from '../lib/store.js';
export const GET = req => open(req, store);
