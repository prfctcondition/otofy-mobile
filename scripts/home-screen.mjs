import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';

export function screen(shell) {
  const path = '/data/local/tmp/mosaic-' + process.pid + '.xml';
  shell('uiautomator', 'dump', path);
  const xml = shell('cat', path);
  shell('rm', path);
  assert.match(xml, /package="com\.otofy\.mobile\.(dev|preview|beta)"/);
  return xml;
}

export async function reveal(shell, id, down = true) {
  const [width,height] = shell('wm','size').match(/\d+x\d+/g).at(-1).split('x').map(Number);
  const x = String(Math.round(width * .55));
  const top = String(Math.round(height * .2)), bottom = String(Math.round(height * .69));
  for (let i=0; i<5; i++) {
    const xml = screen(shell);
    if (xml.includes('resource-id="' + id + '"')) return xml;
    shell('input','swipe',x,down?bottom:top,x,down?top:bottom,'240');
    await wait(800);
  }
  assert.fail('Missing ' + id);
}
