const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const path = require('path');

// httpie yerine fetch tabanli adaptorumuz (RN uyumu icin)
const HTTPIE_SHIM = path.resolve(__dirname, 'src/httpieShim.js');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  resolver: {
    // Windows'ta watchman olmadığından Metro, Gradle'ın olusturup sildigi
    // gecici native build klasorlerini (.cxx, build) izlemeye calisip ENOENT
    // ile cokuyor. Bu klasorleri izleme/cozumleme disinda birakiyoruz.
    blockList: [
      /.*[\\/]android[\\/]app[\\/]\.cxx[\\/].*/,
      /.*[\\/]android[\\/][^\\/]+[\\/]build[\\/].*/,
      /.*[\\/]android[\\/]\.gradle[\\/].*/,
    ],
    // colyseus.js'in bagimliligi httpie, "exports" alaninda Node build'ini
    // seciyor (RN'de olmayan `url` modulunu ister). "browser" kosulunu
    // tercih ettirerek RN uyumlu build'e yonlendiriyoruz.
    unstable_enablePackageExports: true,
    unstable_conditionNames: ['react-native', 'browser', 'require'],
    // `httpie` import'larini fetch tabanli adaptorumuza yonlendir.
    resolveRequest: (context, moduleName, platform) => {
      if (moduleName === 'httpie') {
        return { type: 'sourceFile', filePath: HTTPIE_SHIM };
      }
      return context.resolveRequest(context, moduleName, platform);
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
