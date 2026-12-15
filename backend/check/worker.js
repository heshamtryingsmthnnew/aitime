// Check mode — runs the frozen checker and the formatter off the main thread.
// Both are synchronous, and a high-order derivative can take math.js more than
// ten seconds: on the main thread that would stall every other request.
// run.js starts one worker per check and stops it at CHECKER_TIMEOUT_MS.

'use strict';

const { parentPort, workerData } = require('worker_threads');
const { checkWork } = require('./claims_v2');
const { buildDisplay } = require('./format');
const { forgiveRounding } = require('./rounding');

const { parsed, lineOfStep } = workerData;
const output = forgiveRounding(checkWork(parsed));
const display = buildDisplay(parsed, output, (index) => lineOfStep[index] ?? null);
parentPort.postMessage(JSON.stringify({ output, display })); // exactly what gets stored
