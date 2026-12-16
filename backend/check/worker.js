// Check mode — runs the frozen checker and the formatter off the main thread.
// Both are synchronous, and a high-order derivative can take math.js more than
// ten seconds: on the main thread that would stall every other request.
// run.js starts one worker per check and stops it at CHECKER_TIMEOUT_MS.

'use strict';

const { parentPort, workerData } = require('worker_threads');
const { checkWork } = require('./claims_v2');
const { buildDisplay } = require('./format');
const { forgiveRounding } = require('./rounding');
const precalc = { ...require('./precalc/checker'), ...require('./precalc/display') };

const { parsed, lineOfStep, subject, problem } = workerData;
const lineOf = (index) => lineOfStep[index] ?? null;
const isPrecalc = subject === 'precalculus';
const output = isPrecalc ? precalc.checkWork(parsed, problem) : forgiveRounding(checkWork(parsed));
const display = isPrecalc ? precalc.buildDisplay(output, lineOf) : buildDisplay(parsed, output, lineOf);
parentPort.postMessage(JSON.stringify({ output, display })); // exactly what gets stored
