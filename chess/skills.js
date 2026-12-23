// Chess With Old Tock: My Skills. The machine (machine.js) with a gear for each skill, and a card for the one you touch.
// How a skill is going comes from the notebook: its last ten answers set the gear's metal and speed (stateOf, in train.js), and everything
// ever solved lights its lamps. Lamps only ever go up. What was solved before there was a notebook counts too (quest.solved).
//   const skills = createSkills({ ...the parts play.js has..., machine, quest, train });   skills.open()   skills.open('fork')   skills.stand('fork')   the machine without a card
import { SKILLS, needOf, stateOf } from './train.js';

export const LAMPS = [1, 6, 15, 30, 60]; // puzzles solved on your own and chances taken in real games, for each lamp
export const lampsOf = (n) => LAMPS.filter(l => n >= l).length;
const ABOUT = {
  free: 'A piece nobody is guarding. Take it before it moves.', escape: 'Out of check: move, block, or take the attacker.', save: 'Spot the danger, and don\'t fall for bait.', fork: 'One move that attacks two pieces at once.',
  mate: 'The move the king can\'t escape.', pin: 'A piece that is stuck in front of a bigger one.', trick: 'Take away a guard, or open a surprise attack.',
};
const SAY = { new: 'That one has never been wound. Shall we?', rusty: 'A bit of rust. Three puzzles would shake it loose.', slow: 'It turns. A little practice and it will fly.', good: 'Turning nicely. Keep it oiled.', humming: 'Hear that hum? That is your work, not mine.' };

export function createSkills({ ui, tock, enter, menu, save, inVR, book, quest, machine, train, board }) {
  const day = () => quest.today(), lines = (s) => s.kinds.flatMap(k => book.log(k)).sort((a, b) => a[0] - b[0]), sum = (s, from) => s.kinds.reduce(([a, b], k) => { const [x, y] = book.tally(k)[from]; return [a + x, b + y]; }, [0, 0]);
  const read = (s) => { const before = quest.solved(s.kinds); return { ...s, state: stateOf(lines(s), day(), before), lamps: lampsOf(sum(s, 'puzzles')[0] + sum(s, 'games')[0] + Math.floor(before)) }; };
  const lit = () => { const n = train().count; return n ? (n - 1) % 10 + 1 : 0; }; // ten jewels, then a new row
  function stand(id = null) { board.clear(); board.root.visible = false; machine.show([...SKILLS.map(read), null, null], { jewels: lit(), small: inVR(), at: SKILLS.findIndex(s => s.id === id) }); }
  function open(id = null) {
    enter('skills'); stand(id); const s = SKILLS.find(s => s.id === id), MENU = { label: 'Menu', on: () => menu() }; if (s) return gear(read(s), MENU); const all = machine.list.filter(Boolean), n = train().count;
    ui.show({ kicker: 'MY SKILLS', title: 'Your Machine', body: ['Every gear is a skill. The better you get, the faster it spins.', n ? `*${n}* ${n === 1 ? 'training' : 'trainings'} finished. ${inVR() ? 'Touch' : 'Tap'} a gear to see how it is doing.` : `${inVR() ? 'Touch' : 'Tap'} a gear to see how it is doing.`], buttons: [{ label: 'Train', icon: 'key', kind: 'gold', on: () => train().open() }, MENU] });
    ui.say(all.some(s => s.state === 'humming') ? SAY.humming : all.every(s => s.state === 'new') ? 'My finest machine. It only needs someone to wind it.' : 'Every gear remembers what you taught it.'); tock.react('nod');
    book.wake().then(() => { if (machine.on && !id && ui.model?.title === 'Your Machine') stand(); }); // a game he only now finished reading
  }
  function gear(s, MENU) {
    const L = lines(s).filter(l => l[2] !== 'g').slice(-10), [took, chances] = sum(s, 'games'), next = LAMPS[s.lamps], kind = s.kinds.map(k => [needOf(book.log(k), day()), k]).sort((a, b) => b[0] - a[0])[0][1];
    ui.show({ kicker: 'MY SKILLS', title: s.name, body: [ABOUT[s.id], ...(L.some(l => l[1] === 2) ? [`Puzzles: *${L.filter(l => l[1] === 2).length}* of your last ${L.length} on your own.`] : []), ...(chances ? [`Real games: *${took}* of ${chances} chances.`] : []), next ? `*${s.lamps}* of 5 lamps lit.` : 'All five lamps are lit!'],
      buttons: [{ label: `Practice ${s.name}`, icon: 'target', kind: 'gold', on: () => quest.practise(kind, s.name, { label: 'See My Skills', icon: 'machine', on: () => open(s.id) }) }, { label: 'Back', icon: 'back', on: () => open() }, MENU] });
    ui.say(SAY[s.state]); tock.react(s.state === 'rusty' || s.state === 'new' ? 'think' : 'nod');
  }
  machine.onPress = (i) => { const s = SKILLS[i]; if (s) return open(s.id); ui.say('That peg is waiting for something new.'); };
  return { open, stand, read, machine, button: () => ({ label: 'My Skills', icon: 'machine', on: () => open() }) };
}
