const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// Two short original loops. Android assets let Media3 play without Metro or network.
const patterns = {
  dawn: [57, 64, 69, 71, 72, 71, 64, 60, 53, 60, 64, 69, 67, 64, 60, 55],
  dusk: [50, 57, 62, 65, 69, 65, 62, 57, 48, 55, 60, 64, 67, 64, 60, 55],
};

function render(notes) {
  const hz = 22050;
  const samples = hz * 16;
  const wave = Buffer.alloc(44 + samples * 2);
  wave.write('RIFF');
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.write('WAVEfmt ', 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(hz, 24);
  wave.writeUInt32LE(hz * 2, 28);
  wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34);
  wave.write('data', 36);
  wave.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const time = i / hz;
    const note = notes[Math.floor(time * 2) % notes.length];
    const t = time % 0.5;
    const phase = 2 * Math.PI * 440 * 2 ** ((note - 69) / 12) * t;
    const env = Math.min(1, t * 80, (0.5 - t) * 25) * Math.exp(-4 * t);
    const tone = Math.sin(phase) + 0.35 * Math.sin(phase / 2) + 0.12 * Math.sin(phase * 2);
    wave.writeInt16LE(Math.round(6400 * env * tone), 44 + i * 2);
  }
  return wave;
}

module.exports = config => withDangerousMod(config, ['android', async mod => {
  const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/assets');
  fs.mkdirSync(dir, { recursive: true });
  for (const [id, notes] of Object.entries(patterns)) {
    fs.writeFileSync(path.join(dir, id + '.wav'), render(notes));
  }
  return mod;
}]);
module.exports.patterns = patterns;
module.exports.render = render;
