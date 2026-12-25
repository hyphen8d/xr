// Finds text in Xeno that breaks the rule for periods. Part of tools/smoke.cjs; by itself: node tools/sentences.cjs
//   - text that explains something ends with . ! or ?, also when it is one short sentence: Help cards, the second line of a tip, Missions,
//     wishes, what a thing in the shop does, the line under a name on the Maker's and the bunk's card
//   - titles, names, buttons, labels and counts never end with a period
const fs = require('fs'), path = require('path');
const STR = String.raw`'((?:[^'\\\n]|\\.)+)'`, END = /[.!?]$/, all = (s, re) => [...s.matchAll(re)].map(m => m[1]);

module.exports = function sentences(dir = path.resolve(__dirname, '../xeno')) {
  const bad = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').map(l => l.replace(/(^|\s)\/\/ .*$/, '')).join('\n');
    const strings = all(s, new RegExp(STR, 'g')).filter(t => /^[A-Z][a-z]* /.test(t) && !/[<>{}=]/.test(t));
    const prose = strings.filter(t => (t.split(': ')[0].match(/ [a-z]{2,}/g) || []).length > 1 || /[.!?] [A-Z]/.test(t)); // written like a sentence, or already more than one
    const explains = f === 'bunk.js' ? [] : all(s, new RegExp(String.raw`\b(?:does|how|text|empty|asleep): ${STR}`, 'g')); // bunk.js: its text is on a button
    for (const part of [...all(s, /\binfo: ([^{}\n]*?), (?:free|go): /g), ...all(s, /\bflash\((?:'[^'\n]*'|`[^`\n]*`), ([^\n]*?)(?:, \{ rank|\);)/g)]) explains.push(...all(part.replace(/=== '[^']*'/g, ''), new RegExp(STR, 'g'))); // also when it is one of two
    if (f === 'hint.js' || f === 'words.js') explains.push(...all(s, new RegExp(String.raw`: \['[^'\n]+', ${STR}\]`, 'g')));
    if (f === 'hint.js') explains.push(...all((s.match(/const SCREEN = \{.*?\}/s) || [''])[0], new RegExp(STR, 'g')));
    for (const t of new Set([...prose, ...explains])) if (!END.test(t) && !/: ?$/.test(t)) bad.push(`xeno/${f}: "${t}" needs a period`);
    for (const t of all(s, new RegExp(String.raw`\b(?:title|name|label|go|count): ${STR}`, 'g'))) if (/\.$/.test(t)) bad.push(`xeno/${f}: "${t}" is a title or a button, so no period`);
  }
  return bad;
};
if (require.main === module) { const bad = module.exports(); console.log(bad.join('\n') || 'every sentence ends as it should'); process.exit(bad.length ? 1 : 0); }
