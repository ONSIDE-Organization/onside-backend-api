const { transformSync } = require('esbuild');
const { pathToFileURL } = require('url');

module.exports = {
  process(sourceText, sourcePath) {
    const loader = sourcePath.endsWith('.ts')
      ? 'ts'
      : sourcePath.endsWith('.tsx')
        ? 'tsx'
        : 'js';
    const result = transformSync(sourceText, {
      loader,
      format: 'cjs',
      target: 'node20',
      sourcemap: 'inline',
      sourcefile: sourcePath,
      define: {
        'import.meta.url': JSON.stringify(pathToFileURL(sourcePath).href),
      },
    });
    return { code: result.code, map: result.map };
  },
};
