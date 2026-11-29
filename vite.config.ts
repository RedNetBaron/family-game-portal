import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Each build gets its own id. It is baked into the app and also written to
// /version.json, so a phone running an older copy can tell a newer one is live.
const BUILD_ID = process.env.GITHUB_SHA?.slice(0, 12) || `local-${Date.now().toString(36)}`;

function versionFile(): Plugin {
  return {
    name: 'version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) + '\n' });
    },
  };
}

export default defineConfig({
  plugins: [react(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
});
