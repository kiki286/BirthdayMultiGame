import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import content from './content.js';
import { createApp } from './server/app.js';
import { isHosted, siteAddresses } from './server/network.js';

const port = Number(process.env.PORT ?? 3000);
const dataFile = process.env.DATA_FILE ?? fileURLToPath(new URL('./data/state.json', import.meta.url));
const hosted = isHosted(process.env);

function passcodeToUse() {
  const chosen = process.env.PASSCODE?.trim();
  if (chosen) return chosen;
  if (hosted) {
    console.error('No passcode is set. In Render, open Environment, add PASSCODE and save.');
    process.exit(1);
  }
  const file = path.join(path.dirname(dataFile), 'passcode.txt');
  if (existsSync(file) && readFileSync(file, 'utf8').trim()) return readFileSync(file, 'utf8').trim();
  const words = ['spire', 'potion', 'goggles', 'knight', 'dragon', 'jester', 'mickey', 'tourney'];
  const made = `${words[randomInt(words.length)]}-${words[randomInt(words.length)]}-${randomInt(100, 1000)}`;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${made}\n`);
  return made;
}

const passcode = passcodeToUse();
const { base, join } = siteAddresses(process.env, port, os.networkInterfaces());
const app = createApp({ content, dataFile, passcode, join, behindProxy: hosted });
try {
  await app.listen(port, process.env.HOST ?? '0.0.0.0');
  console.log(`\n${content.title} is on.\n\n  Players join:   ${base ?? '(this address)'}\n  TV:             ${base ?? ''}/tv\n  Control panel:  ${base ?? ''}/control\n  Passcode:       ${hosted ? 'the PASSCODE set in Render' : passcode}\n`);
} catch (error) {
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(`Port ${port} is in use. Stop whatever is using it, or run: PORT=3001 npm start`);
  process.exit(1);
}
