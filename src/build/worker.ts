import { finishAnchors, makeSheet, SheetSpec } from '../gen/make.ts';
import { finishSheet, transferables } from './build.ts';

self.onmessage = (e: MessageEvent<{ id: number; spec: SheetSpec }>) => {
  const { id, spec } = e.data;
  try {
    const t = Date.now(), s = makeSheet(spec), b = finishSheet(s, Date.now() - t);
    finishAnchors(s);
    (self as unknown as Worker).postMessage({ id, built: b }, transferables(b));
  } catch (err) { (self as unknown as Worker).postMessage({ id, error: String((err as Error).stack ?? err) }); }
};
(self as unknown as Worker).postMessage({ id: 0 }); // awake
