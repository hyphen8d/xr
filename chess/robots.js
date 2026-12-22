// Chess Quest: the ladder of robot opponents, weakest first. Beat one to meet the next.
// name and tag are shown on the card. look is how tock.js repaints and reshapes Old Tock into this robot (colours, head size, ears, mustache, winding key).
// say is what it says ({x} = the piece it took).
// helloBlack and againBlack: what it says instead when you play Black, if the usual words don't fit.
// How each one thinks (brain.js):
//   depth: how far the engine looks before the robot judges the moves.   wobble: how much it misjudges a move, in hundredths of a pawn.
//   blind: how easily it overlooks an attacker or a trick (0 = never, 1 = like a beginner, more = worse).
//   sees: how often it spots a checkmate in one it could give.   greed: how much it loves taking things.   checks: how much it loves giving check.
//   queen: how it feels about bringing the queen out early.   finish: how shaky it gets once it is winning easily (1 = as shaky as ever).   mercy: [how far ahead, how much blinder it gets then], so a lost game can still turn.
export const ROBOTS = {
  tock: { name: 'Old Tock', tag: 'Easy Going', depth: 5, blind: 2.4, wobble: 130, sees: 0.35, greed: 15, checks: 25, mercy: [100, 2.5], finish: 1,
    say: { hello: 'A proper game! You have the White pieces. I will go easy.', again: 'Again? Splendid. You have the White pieces.', helloBlack: 'A proper game! You have the Black pieces, so I go first.', againBlack: 'Again? Splendid. You have the Black pieces. I go first.', take: ['I will take that {x}, thank you.', 'Your {x} was very tempting.', 'Snip, snap.'], check: 'Check. Mind your king.',
      idle: ['Your move. No rush.', 'Hmm. My gears like this one.', 'What will you do about that?', 'Take your time. I have plenty.'], beaten: ['Checkmate! You have unwound me. Well played!', 'Checkmate! My springs are ringing. Bravo!'], wins: 'Checkmate. A good fight. Shall we wind up another?', draw: 'A draw. We are evenly wound today.' } },
  pip: { name: 'Pip', tag: 'Grabs Everything', look: { body: 0xd8483c, trim: 0xf0c468, eye: 0x18c8e8, head: [0.86, 0.88, 0.9], ears: 1.3, mustache: false }, depth: 6, blind: 1.5, wobble: 100, sees: 0.6, greed: 40, checks: 15, queen: 25, mercy: [200, 1.5], finish: 0.6,
    say: { hello: 'Hi! I am Pip. I am fast. Watch your pieces!', again: 'Again, again! You go first.', againBlack: 'Again, again! Me first!', take: ['Mine! One {x} for Pip.', 'Ooh, a {x}. Yoink!', 'Got it, got it, got it.'], check: 'Check! Ha!',
      idle: ['Go go go.', 'What can I grab next?', 'Your turn. I am counting.', 'Tick tick tick.'], beaten: ['Checkmate?! I was busy grabbing things!', 'Aw, sprockets. You got me!'], wins: 'Checkmate! Pip wins! Want another go?', draw: 'A draw? Nobody gets the prize.' } },
  dot: { name: 'Dot', tag: 'Careful', look: { body: 0xe6dfcc, trim: 0x6f9fd0, eye: 0x2f7fe0, gold: 0x9fc4ea, head: [0.94, 1.08, 0.95], ears: 0.75, mustache: false, key: false }, depth: 6, blind: 1.0, wobble: 70, sees: 0.8, greed: 10, checks: 10,
    say: { hello: 'Good day. I am Dot. I check everything twice.', again: 'A rematch. I have oiled my joints.', take: ['One {x}, filed away.', 'That {x} was not guarded. I checked.', 'Noted, and taken.'], check: 'Check. Please see to your king.',
      idle: ['Measured twice. Moved once.', 'Your move. I am taking notes.', 'Interesting. Do go on.', 'Everything is in its place.'], beaten: ['Checkmate. I did not measure that. Well played.', 'Checkmate! I shall write that one down.'], wins: 'Checkmate. Tidy, if I say so myself.', draw: 'A draw. Perfectly balanced.' } },
  rivet: { name: 'Rivet', tag: 'Tough', look: { body: 0x6a7078, trim: 0xc65a28, eye: 0xff4a1c, gold: 0xc65a28, hair: 0x2a2d33, head: [1.14, 0.9, 1.05], ears: 1.1, mustache: false, key: false }, depth: 8, blind: 0.7, wobble: 50, sees: 0.95, greed: 10,
    say: { hello: 'Rivet. I do not break easy. Your move.', again: 'Back for more? Good.', helloBlack: 'Rivet. I do not break easy. I go first.', take: ['That {x} is scrap now.', 'One {x}. Clang.', 'I will keep that.'], check: 'Check.',
      idle: ['Solid.', 'That will hold.', 'Your move.', 'Hm. Try and bend me.'], beaten: ['Checkmate. Huh. You bent me.', 'Checkmate. Good and proper. Respect.'], wins: 'Checkmate. Come back when you are forged harder.', draw: 'A draw. Neither of us cracked.' } },
  vane: { name: 'Vane', tag: 'Sharp', look: { body: 0x4fa08c, trim: 0xf0c468, eye: 0xe8f6ff, head: [0.86, 1.16, 0.9], ears: 0.7, mustache: false }, depth: 8, blind: 0.42, wobble: 35, sees: 1,
    say: { hello: 'I am Vane. I always know which way the wind blows.', again: 'The wind has turned. Shall we?', take: ['Your {x} blew away.', 'I felt that {x} coming loose.', 'Swept up.'], check: 'Check. A cold gust for your king.',
      idle: ['I felt that coming.', 'The wind is picking up.', 'Which way will you turn?', 'Steady now.'], beaten: ['Checkmate. I did not see that storm coming.', 'Checkmate! You turned me right around.'], wins: 'Checkmate. The wind was at my back today.', draw: 'A draw. A still day.' } },
  zenith: { name: 'Zenith', tag: 'Champion', look: { body: 0x2c3a78, trim: 0xf3cf7a, eye: 0xb48cff, hair: 0xf3cf7a, head: [1, 1.06, 1], ears: 1.2, key: false }, depth: 10, blind: 0.3, wobble: 28, sees: 1,
    say: { hello: 'I am Zenith. Few climb this high. Show me how you did it.', again: 'Once more, then. I have been watching the stars.', take: ['Your {x} has set.', 'One {x}, eclipsed.', 'As the charts foretold.'], check: 'Check.',
      idle: ['The stars agree.', 'I have seen this sky before.', 'Your move, climber.', 'Look further.'], beaten: ['Checkmate. The sky has a new brightest star.', 'Checkmate. Remarkable. The top of the ladder is yours.'], wins: 'Checkmate. The summit is still mine. Climb again.', draw: 'A draw with Zenith. Few can say that.' } },
};
export const LADDER = Object.keys(ROBOTS);
