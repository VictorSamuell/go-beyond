import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Optional desktop asset. Never import the recording into a JS bundle or assets/.
export function localSoundtrack() {
  let source, output;
  return {
    name: 'go-beyond-local-soundtrack',
    config(config, { command }) {
      source = resolve(config.root || '.', '.runtime/soundtrack.mp3');
      const url = command === 'build' ? '/soundtrack.mp3' : '/.runtime/soundtrack.mp3';
      return { define: { 'import.meta.env.GB_TRACK': JSON.stringify(existsSync(source) ? url : '') } };
    },
    configResolved(config) {
      output = resolve(config.root, config.build.outDir, 'soundtrack.mp3');
    },
    writeBundle() {
      if (existsSync(source)) copyFileSync(source, output);
    },
  };
}
