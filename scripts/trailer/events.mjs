// Prints what sounds when: node events.mjs youtube|tiktok > events.json
import { CUTS, events } from './cut.mjs';

console.log(JSON.stringify(events(CUTS[process.argv[2]])));
