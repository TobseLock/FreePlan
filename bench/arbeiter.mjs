/** Startet den Worker des Programms in einem Node-Thread. So misst der Benchmark genau den Code, der auch im Browser läuft. */
import { parentPort, workerData } from 'node:worker_threads';
import './laden.mjs';

globalThis.self = { onmessage: null, postMessage: daten => parentPort.postMessage(daten) };
await import(workerData.planerWorker);
parentPort.on('message', data => self.onmessage({ data }));
