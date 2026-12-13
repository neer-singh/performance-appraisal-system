const path = require('node:path');
const transformer = require('ts-jest').default.createTransformer({
  tsconfig: path.resolve(__dirname, '..', '..', 'tsconfig.jest.json'),
});

module.exports = {
  process(source, filename, options) {
    const compatibleSource = source.replace(/\bimport\.meta\.env\.DEV\b/g, 'true');
    return transformer.process(compatibleSource, filename, options);
  },
  getCacheKey(source, filename, options) {
    const compatibleSource = source.replace(/\bimport\.meta\.env\.DEV\b/g, 'true');
    return transformer.getCacheKey(compatibleSource, filename, options);
  },
};
