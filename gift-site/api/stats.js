import { stats } from '../lib/stats.js';
import store from '../lib/store.js';
export const GET = req => stats(req, store);
export const POST = GET;
