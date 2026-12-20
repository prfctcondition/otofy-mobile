const { withProjectBuildGradle } = require('expo/config-plugins');

// Ninja bundled with CMake 3.22 cannot create long object paths on Windows.
// Have CMake hash them before Ninja sees them, including in native dependencies.
const snippet = `
// Otofy Windows object paths
if (System.getProperty("os.name").startsWith("Windows")) {
  allprojects { p ->
    ["com.android.library", "com.android.application"].each { pluginId ->
      p.pluginManager.withPlugin(pluginId) {
        if (pluginId == "com.android.application") {
          def key = Integer.toHexString(p.rootDir.absolutePath.hashCode())
          p.android.externalNativeBuild.cmake.buildStagingDirectory =
              new File(System.getProperty("user.home"), ".cxx/otofy-" + key)
        }
        p.android.defaultConfig.externalNativeBuild.cmake.arguments("-DCMAKE_OBJECT_PATH_MAX=250")
      }
    }
  }
}
`;

module.exports = config => withProjectBuildGradle(config, mod => {
  if (!mod.modResults.contents.includes('// Otofy Windows object paths')) {
    mod.modResults.contents = snippet + mod.modResults.contents;
  }
  return mod;
});
