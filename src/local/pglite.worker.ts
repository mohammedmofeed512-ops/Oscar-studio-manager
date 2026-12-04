// One shared database for all open tabs/windows of the app (the first tab runs it, the others talk to it)
import { PGlite } from '@electric-sql/pglite';
import { worker } from '@electric-sql/pglite/worker';

worker({
  async init() {
    // relaxed: queries don't wait for the device storage (fast); the app calls syncToFs()
    // after every save, and here that call really waits until the data is written.
    const pg = new PGlite('idb://oscar-studio', { relaxedDurability: true });
    await pg.waitReady;
    let chain: Promise<void> = Promise.resolve();
    (pg as any).syncToFs = () => {
      chain = chain.then(() => (pg as any).fs.syncToFs(false)).catch(() => {});
      return chain;
    };
    return pg;
  },
});
