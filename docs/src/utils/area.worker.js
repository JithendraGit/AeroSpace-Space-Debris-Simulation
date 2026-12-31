// Runs the search off the main thread so the globe keeps moving
import { rankForPlace } from './areaThreat.js';

onmessage = ({ data }) => postMessage(rankForPlace(data.debris, data.lat, data.lon));
