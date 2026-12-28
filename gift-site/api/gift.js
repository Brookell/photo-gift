import { save } from '../lib/gift.js';
import store from '../lib/store.js';
export const POST = req => save(req, store);
