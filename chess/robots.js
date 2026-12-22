// ON HOLD, not in the game: names, looks and words for robots other than Old Tock. Every game is against Old Tock, at one of six levels (levels.js).
// look is how tock.js repaints and reshapes Old Tock into this robot (colours, head size, ears, mustache, winding key).
// say is what it says ({x} = the piece it took). helloBlack and againBlack: what it says instead when you play Black, if the usual words don't fit.
export const ROBOTS = {
  tock: { name: 'Old Tock' },
  pip: { name: 'Pip', look: { body: 0xd8483c, trim: 0xf0c468, eye: 0x18c8e8, head: [0.86, 0.88, 0.9], ears: 1.3, mustache: false },
    say: { hello: 'Hi! I am Pip. I am fast. Watch your pieces!', again: 'Again, again! You go first.', againBlack: 'Again, again! Me first!', take: ['Mine! One {x} for Pip.', 'Ooh, a {x}. Yoink!', 'Got it, got it, got it.'], check: 'Check! Ha!',
      idle: ['Go go go.', 'What can I grab next?', 'Your turn. I am counting.', 'Tick tick tick.'], beaten: ['Checkmate?! I was busy grabbing things!', 'Aw, sprockets. You got me!'], wins: 'Checkmate! Pip wins! Want another go?', draw: 'A draw? Nobody gets the prize.' } },
  dot: { name: 'Dot', look: { body: 0xe6dfcc, trim: 0x6f9fd0, eye: 0x2f7fe0, gold: 0x9fc4ea, head: [0.94, 1.08, 0.95], ears: 0.75, mustache: false, key: false },
    say: { hello: 'Good day. I am Dot. I check everything twice.', again: 'A rematch. I have oiled my joints.', take: ['One {x}, filed away.', 'That {x} was not guarded. I checked.', 'Noted, and taken.'], check: 'Check. Please see to your king.',
      idle: ['Measured twice. Moved once.', 'Your move. I am taking notes.', 'Interesting. Do go on.', 'Everything is in its place.'], beaten: ['Checkmate. I did not measure that. Well played.', 'Checkmate! I shall write that one down.'], wins: 'Checkmate. Tidy, if I say so myself.', draw: 'A draw. Perfectly balanced.' } },
  rivet: { name: 'Rivet', look: { body: 0x6a7078, trim: 0xc65a28, eye: 0xff4a1c, gold: 0xc65a28, hair: 0x2a2d33, head: [1.14, 0.9, 1.05], ears: 1.1, mustache: false, key: false },
    say: { hello: 'Rivet. I do not break easy. Your move.', again: 'Back for more? Good.', helloBlack: 'Rivet. I do not break easy. I go first.', take: ['That {x} is scrap now.', 'One {x}. Clang.', 'I will keep that.'], check: 'Check.',
      idle: ['Solid.', 'That will hold.', 'Your move.', 'Hm. Try and bend me.'], beaten: ['Checkmate. Huh. You bent me.', 'Checkmate. Good and proper. Respect.'], wins: 'Checkmate. Come back when you are forged harder.', draw: 'A draw. Neither of us cracked.' } },
  vane: { name: 'Vane', look: { body: 0x4fa08c, trim: 0xf0c468, eye: 0xe8f6ff, head: [0.86, 1.16, 0.9], ears: 0.7, mustache: false },
    say: { hello: 'I am Vane. I always know which way the wind blows.', again: 'The wind has turned. Shall we?', take: ['Your {x} blew away.', 'I felt that {x} coming loose.', 'Swept up.'], check: 'Check. A cold gust for your king.',
      idle: ['I felt that coming.', 'The wind is picking up.', 'Which way will you turn?', 'Steady now.'], beaten: ['Checkmate. I did not see that storm coming.', 'Checkmate! You turned me right around.'], wins: 'Checkmate. The wind was at my back today.', draw: 'A draw. A still day.' } },
  zenith: { name: 'Zenith', look: { body: 0x2c3a78, trim: 0xf3cf7a, eye: 0xb48cff, hair: 0xf3cf7a, head: [1, 1.06, 1], ears: 1.2, key: false },
    say: { hello: 'I am Zenith. Few climb this high. Show me how you did it.', again: 'Once more, then. I have been watching the stars.', take: ['Your {x} has set.', 'One {x}, eclipsed.', 'As the charts foretold.'], check: 'Check.',
      idle: ['The stars agree.', 'I have seen this sky before.', 'Your move, climber.', 'Look further.'], beaten: ['Checkmate. The sky has a new brightest star.', 'Checkmate. Remarkable. The top of the ladder is yours.'], wins: 'Checkmate. The summit is still mine. Climb again.', draw: 'A draw with Zenith. Few can say that.' } },
};
