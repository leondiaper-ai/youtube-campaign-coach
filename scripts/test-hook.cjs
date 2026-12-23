/**
 * Lets Node run the TypeScript tests with what is already installed.
 * Also blocks the network, so a test can never touch YouTube or live campaign data,
 * and starts the clock on a fixed day, so a test cannot start failing just because time passed.
 */
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  const target = request.startsWith('@/') ? path.join(root, 'src', request.slice(2)) : request;
  return resolve.call(this, target, ...rest);
};
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, file) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
      },
    });
    module._compile(outputText, file);
  };
}

globalThis.fetch = async () => { throw new Error('Network is blocked in tests'); };

const RealDate = Date;
const offset = RealDate.UTC(2026, 11, 23, 12) - RealDate.now();
globalThis.Date = class extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(RealDate.now() + offset); }
  static now() { return RealDate.now() + offset; }
};
