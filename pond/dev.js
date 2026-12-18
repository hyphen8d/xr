// Blossom Pond: test tools for testing progression on the real device.
//
// Open https://hyphen8d.github.io/xr/pond/?dev=1 once and a small "Tools" button stays on the menu
// (remembered on this device; ?dev=0 hides it again). The Tools page has:
//   Unlock All   shows every streak reward (golden koi, blossom rain, lantern festival) and a full,
//                grown pond. Real minutes, streak and koi keep counting underneath, so turning it
//                off shows normal progression again. (Exercises, lengths and Night are always open.)
//   Sound Layers  switch each nature sound and the music on or off, to find one that sounds off (not saved).
//   Reset Progress  back to a fresh start (second tap confirms), koi too. The old progress (stats
//                and the koi log) is kept in pond:undo, so Undo Reset brings it back.
// Unlike the test flags (?unlock, ?min ...), these are real settings and do save.
import { Save } from './save.js';

const DEF = { tools: false, unlockAll: false };

export function createDev(Q) {
  const d = Object.assign({ ...DEF }, Save.json('dev', {}));
  if (Q.get('dev') === '1' || Q.get('dev') === '0') { d.tools = Q.get('dev') === '1'; if (!d.tools) d.unlockAll = false; Save.set('dev', d); }
  let confirm = false;
  const save = () => Save.set('dev', d);
  const blank = () => ({ minutes: 0, sessions: 0, streak: 0, best: 0, lastDay: '' });

  return {
    get tools() { return d.tools; },
    get unlockAll() { return d.tools && d.unlockAll; },
    // the Tools page, in panel coordinates (1024 x 760)
    view(stats) {
      const undo = Save.json('undo', null);
      const items = [
        { id: 'dev:unlock', x: 212, y: 250, w: 600, h: 84, label: `Unlock All: ${d.unlockAll ? 'On' : 'Off'}`, sub: d.unlockAll ? 'All Streak Rewards And A Full Pond, Progress Still Counts' : 'Normal Progression', state: d.unlockAll ? 'on' : 'off', big: 30 },
        { id: 'dev:reset', x: 212, y: 360, w: 600, h: 84, label: confirm ? 'Tap Again To Reset' : 'Reset Progress', sub: confirm ? 'Minutes, Streak And Koi Go Back To Zero' : 'Start Fresh', state: confirm ? 'on' : 'off', big: 30 },
      ];
      if (undo) items.push({ id: 'dev:undo', x: 212, y: 470, w: 600, h: 70, label: `Undo Reset (${Math.round(undo.minutes || 0)} Min, ${undo.streak || 0} Day Streak)`, state: 'off', big: 24 });
      items.push({ id: 'dev:hide', x: 212, y: 566, w: 290, h: 70, label: 'Hide Tools', state: 'off', big: 26 });
      items.push({ id: 'dev:sound', x: 212, y: 656, w: 600, h: 70, label: 'Sound Layers', sub: 'Turn Each Sound On Or Off', state: 'off', big: 26 });
      items.push({ id: 'dev:back', x: 522, y: 566, w: 290, h: 70, label: 'Back', state: 'go', big: 30 });
      const line = `Now: ${Math.round(stats.minutes)} Minutes   ·   ${stats.sessions} Sessions   ·   ${stats.streak} Day Streak`;
      return { title: 'Test Tools', lines: [[line, 170, 26]], items };
    },
    // returns 'back', 'changed' or 'reset'
    act(v, stats) {
      if (v !== 'reset') confirm = false;
      if (v === 'unlock') { d.unlockAll = !d.unlockAll; save(); return 'changed'; }
      if (v === 'reset') {
        if (!confirm) { confirm = true; return 'stay'; }
        confirm = false; Save.set('undo', { ...stats, log: Save.json('log', []), days: Save.json('days', {}) }); Object.assign(stats, blank()); Save.set('stats', stats); Save.set('log', []); Save.set('days', {}); return 'reset';
      }
      if (v === 'undo') { const u = Save.json('undo', null); if (u) { const { log, days, ...st } = u; Object.assign(stats, blank(), st); Save.set('stats', stats); if (Array.isArray(log)) Save.set('log', log); if (days && typeof days === 'object') Save.set('days', days); Save.set('undo', null); } return 'reset'; }
      if (v === 'sound') return 'sound';
      if (v === 'hide') { d.tools = false; d.unlockAll = false; save(); return 'back'; }
      return 'back';
    },
  };
}
