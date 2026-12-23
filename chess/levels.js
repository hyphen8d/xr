// Chess With Old Tock: the six levels of Old Tock, easiest first. Beat one to open the next. He looks the same on all of them and plays smarter.
// wins: when he beats you. celebrate.js adds something you did well.
// The keys are the names the saves use (chess:wins, chess:game, chess:review). They come from when each step up was another robot, so never
// change them: Colson's wins hang on them. Nothing on screen shows them. The other robots' looks and words wait in robots.js.
// tag is shown on the card. say is what he says at this level, on top of SAY ({x} = the piece he took).
// helloBlack and againBlack: what he says instead when you play Black, if the usual words don't fit.
// How he thinks (brain.js):
//   depth: how far the engine looks before he judges the moves.   wobble: how much he misjudges a move, in hundredths of a pawn.
//   blind: how easily he overlooks an attacker or a trick (0 = never, 1 = like a beginner, more = worse).
//   sees: how often he spots a checkmate in one he could give.   greed: how much he loves taking things.   checks: how much he loves giving check.
//   queen: how he feels about bringing the queen out early.   finish: how shaky he gets once he is winning easily (1 = as shaky as ever).   mercy: [how far ahead, how much blinder he gets then], so a lost game can still turn.
const SAY = {
  again: 'Again? Splendid. You have the White pieces.', againBlack: 'Again? Splendid. You have the Black pieces. I go first.', check: 'Check. Mind your king.',
  take: ['I will take that {x}, thank you.', 'Your {x} was very tempting.', 'Snip, snap.'],
  idle: ['Your move. No rush.', 'Hmm. My gears like this one.', 'What will you do about that?', 'Take your time. I have plenty.'],
  wins: 'Checkmate. A good fight.', draw: 'A draw. We are evenly wound today.',
};
const MIND = {
  tock: { tag: 'Easy Going', depth: 5, blind: 2.4, wobble: 130, sees: 0.35, greed: 15, checks: 25, mercy: [100, 2.5], finish: 1,
    say: { hello: 'A proper game! You have the White pieces. I will go easy.', helloBlack: 'A proper game! You have the Black pieces, so I go first.', beaten: ['Checkmate! You have unwound me. Well played!', 'Checkmate! My springs are ringing. Bravo!'] } },
  pip: { tag: 'Grabs Everything', depth: 6, blind: 1.5, wobble: 100, sees: 0.6, greed: 40, checks: 15, queen: 25, mercy: [200, 1.5], finish: 0.6,
    say: { hello: 'One more turn of my key. I feel grabby. Watch your pieces!', take: ['Mine! One {x} for my collection.', 'Ooh, a {x}. I could not resist.', 'Snip, snap.'], beaten: ['Checkmate! I was too busy grabbing things.', 'Checkmate! Greedy gears. You got me.'] } },
  dot: { tag: 'Careful', depth: 6, blind: 1.0, wobble: 70, sees: 0.8, greed: 10, checks: 10,
    say: { hello: 'A careful mood today. I shall check everything twice.', take: ['That {x} was not guarded. I checked.', 'One {x}, noted and taken.', 'I looked twice. It is mine.'], beaten: ['Checkmate! I looked twice and still missed it. Well played.', 'Checkmate! I shall write that one down.'] } },
  rivet: { tag: 'Tough', depth: 8, blind: 0.7, wobble: 50, sees: 0.95, greed: 10,
    say: { hello: 'My springs are tight now. You will have to work for this one.', idle: ['That will hold.', 'Your move. Think it through.', 'My gears are turning nicely.', 'What will you do about that?'], beaten: ['Checkmate! You bent my toughest spring. Bravo!', 'Checkmate! Good and proper. I am impressed.'] } },
  vane: { tag: 'Sharp', depth: 8, blind: 0.42, wobble: 35, sees: 1,
    say: { hello: 'Fresh oil in every joint. I miss very little today.', idle: ['I saw that coming.', 'Look twice at that one.', 'Your move. No rush.', 'My gears like this one.'], beaten: ['Checkmate! I did not see that coming.', 'Checkmate! You were sharper than me today.'] } },
  zenith: { tag: 'Champion', depth: 10, blind: 0.3, wobble: 28, sees: 1,
    say: { hello: 'Fully wound! This is the very best I can play. Show me what you know.', idle: ['Look further ahead.', 'I have seen this one before.', 'Your move, champion.', 'Every gear is turning.'], beaten: ['Checkmate! You beat me at my very best. I am so proud.', 'Checkmate! The hall has a new champion.'], wins: 'Checkmate. You made me use every gear.' } },
};
export const LADDER = Object.keys(MIND);
export const LEVELS = Object.fromEntries(LADDER.map((id, i) => [id, { ...MIND[id], name: 'Old Tock', level: i + 1, label: `Level ${i + 1}`, say: { ...SAY, ...MIND[id].say } }]));
