// Somebody is working on this computer. Everything the tests start shares a fifth of its processors, at the lowest priority,
// however many of them run at the same time. CORES=16 gives them more: for measuring what the game itself needs, or at night.
import { spawnSync } from 'node:child_process';
import { constants, cpus, setPriority } from 'node:os';

/** for this process and everything it starts from now on */
export function gentle() {
  setPriority(constants.priority.PRIORITY_LOW); if (process.env.GENTLE) return; process.env.GENTLE = '1'; // whatever started us has seen to the rest
  const all = cpus().length, n = Math.min(all, +(process.env.CORES ?? Math.max(2, Math.floor(all / 5)))); if (n >= all || all > 63) return;
  const mask = ((1n << BigInt(n)) - 1n) << BigInt(all - n); // the last ones: Windows prefers the first
  if (process.platform === 'win32') spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${process.pid}).ProcessorAffinity = [IntPtr][int64]${mask}`], { windowsHide: true });
  else if (process.platform === 'linux') spawnSync('taskset', ['-cp', `${all - n}-${all - 1}`, String(process.pid)]);
}
