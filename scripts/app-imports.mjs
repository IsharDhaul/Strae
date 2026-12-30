// Lets Node run the app's own TypeScript in tests. The app's imports leave out file endings and use
// `@/` for `src/`, which Metro understands and Node doesn't.
import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = new URL('../src/', import.meta.url);

registerHooks({
  resolve(name, context, next) {
    if (!/^(@\/|\.\.?\/)/.test(name)) return next(name, context);
    const path = fileURLToPath(name.startsWith('@/') ? new URL(name.slice(2), src) : new URL(name, context.parentURL));
    const file = [path, `${path}.ts`, `${path}/index.ts`].find((each) => existsSync(each) && statSync(each).isFile());
    return file ? next(pathToFileURL(file).href, context) : next(name, context);
  },
});
