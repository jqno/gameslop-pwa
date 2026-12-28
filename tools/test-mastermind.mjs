import M from './mastermind.mjs';

const { CODE_LENGTH, COLOURS, TURNS, EMPTY, DIFFICULTIES } = M;
const SAMPLES = Number(process.env.SAMPLES || 20);

let failures = 0;
let count = 0;

function test(name, fn) {
  count++;
  try {
    fn();
    process.stdout.write(`  ok   ${name}\n`);
  } catch (e) {
    failures++;
    process.stdout.write(`  FAIL ${name}\n       ${e.message}\n`);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function eq(a, b, message) {
  if (a !== b) throw new Error(`${message}: expected ${b}, got ${a}`);
}

function guessWith(code, guess) {
  return Object.assign({ guess }, M.feedback(code, guess));
}

function wrongGuess(code, colours) {
  const allZero = new Array(CODE_LENGTH).fill(0);
  if (allZero.join(',') !== code.join(',')) return allZero;
  return new Array(CODE_LENGTH).fill(1 % colours);
}

const rand = M.rng(23);
const puzzles = [];
for (const difficulty of Object.keys(DIFFICULTIES)) {
  for (const colours of COLOURS) {
    for (let k = 0; k < SAMPLES; k++) puzzles.push(M.makePuzzle(difficulty, colours, rand));
  }
}

console.log(`mastermind — ${SAMPLES} codes per difficulty and colour count\n`);

const feedbackRand = M.rng(5);

test('feedback counts exact and misplaced pegs with duplicates counted once', () => {
  let fb = M.feedback([0, 1, 2, 3], [0, 1, 2, 3]);
  eq(fb.exact, 4, 'all exact');
  eq(fb.misplaced, 0, 'nothing misplaced');

  fb = M.feedback([0, 1, 2, 3], [3, 2, 1, 0]);
  eq(fb.exact, 0, 'reversed exact');
  eq(fb.misplaced, 4, 'reversed misplaced');

  fb = M.feedback([0, 0, 0, 1], [0, 0, 1, 0]);
  eq(fb.exact, 2, 'duplicates exact');
  eq(fb.misplaced, 2, 'duplicates misplaced');

  fb = M.feedback([0, 0, 1, 1], [0, 1, 2, 3]);
  eq(fb.exact, 1, 'partial exact');
  eq(fb.misplaced, 1, 'partial misplaced');

  fb = M.feedback([0, 1, 2, 3], [0, 0, 0, 0]);
  eq(fb.exact, 1, 'one exact');
  eq(fb.misplaced, 0, 'an exact peg is not also misplaced');

  fb = M.feedback([4, 4, 4, 4], [5, 5, 5, 5]);
  eq(fb.exact, 0, 'no exact');
  eq(fb.misplaced, 0, 'no misplaced');
  eq(M.totalCorrect(fb), 0, 'total is zero');

  fb = M.feedback([0, 1, 2, 3], [3, 2, 1, 0]);
  eq(M.totalCorrect(fb), 4, 'total adds exact and misplaced');
});

test('feedback positions follow the guess order and match the totals', () => {
  eq(M.feedbackPositions([0, 0, 0, 1], [0, 0, 1, 0]).join(','),
    ['exact', 'exact', 'misplaced', 'misplaced'].join(','), 'duplicates stay in input order');
  eq(M.feedbackPositions([0, 1, 2, 3], [3, 2, 1, 0]).join(','),
    ['misplaced', 'misplaced', 'misplaced', 'misplaced'].join(','), 'reversed guess');
  eq(M.feedbackPositions([0, 1, 2, 3], [0, 1, 3, 2]).join(','),
    ['exact', 'exact', 'misplaced', 'misplaced'].join(','), 'prefix exact');
  eq(M.feedbackPositions([0, 0, 1, 2], [1, 1, 0, 0]).join(','),
    ['misplaced', 'empty', 'misplaced', 'misplaced'].join(','), 'duplicate matched once');
  eq(M.feedbackPositions([0, 1, 2, 3], [0, 0, 0, 0]).join(','),
    ['exact', 'empty', 'empty', 'empty'].join(','), 'exact peg is not reused');

  for (let trial = 0; trial < 500; trial++) {
    const colours = 4 + Math.floor(feedbackRand() * 5);
    const code = M.generateCode(colours, feedbackRand);
    const guess = M.generateCode(colours, feedbackRand);
    const marks = M.feedbackPositions(code, guess);
    const fb = M.feedback(code, guess);
    eq(marks.length, CODE_LENGTH, 'mark count');
    eq(marks.filter((m) => m === 'exact').length, fb.exact, 'exact count');
    eq(marks.filter((m) => m === 'misplaced').length, fb.misplaced, 'misplaced count');
    for (let i = 0; i < CODE_LENGTH; i++) {
      eq(marks[i] === 'exact', code[i] === guess[i], `exact mark at ${i}`);
    }
  }
});

test('generated codes are valid for every colour count and seeded', () => {
  for (const p of puzzles) {
    assert(M.validCode(p.colours, p.code), `${p.difficulty} ${p.colours} code invalid`);
    eq(p.code.length, CODE_LENGTH, 'code length');
    assert(DIFFICULTIES[p.difficulty], 'valid difficulty');
  }
  const a = M.generateCode(6, M.rng(99));
  const b = M.generateCode(6, M.rng(99));
  eq(a.join(','), b.join(','), 'same seed gives the same code');
  const seen = new Set();
  for (let i = 0; i < 400; i++) seen.add(M.generateCode(6, rand).join(','));
  assert(seen.size > 1, 'different draws vary');
});

test('winning and losing are tracked correctly', () => {
  const p = { difficulty: 'normal', colours: 6, code: [0, 1, 2, 3] };
  const state = M.freshState();
  eq(state.current.join(','), [-1, -1, -1, -1].join(','), 'fresh slots empty');
  assert(!M.isWon(p, state), 'fresh is not won');
  assert(!M.isLost(p, state), 'fresh is not lost');
  assert(!M.isOver(p, state), 'fresh is not over');

  for (let i = 0; i < TURNS - 1; i++) {
    state.guesses.push(guessWith(p.code, [5, 5, 5, 5]));
  }
  assert(!M.isLost(p, state), 'not lost before the last turn');
  assert(!M.isOver(p, state), 'not over before the last turn');
  state.guesses.push(guessWith(p.code, [0, 1, 2, 3]));
  assert(M.isWon(p, state), 'winning on the last turn wins');
  assert(!M.isLost(p, state), 'winning on the last turn is not a loss');
  assert(M.isOver(p, state), 'won is over');

  const lost = M.freshState();
  for (let i = 0; i < TURNS; i++) lost.guesses.push(guessWith(p.code, [5, 5, 5, 5]));
  assert(!M.isWon(p, lost), 'all wrong is not won');
  assert(M.isLost(p, lost), 'all wrong ten times is lost');
  assert(M.isOver(p, lost), 'lost is over');
});

test('state round-trips and bad data is rejected', () => {
  const p = puzzles[0];
  const state = M.freshState();
  state.current[0] = 2;
  state.current[2] = p.colours - 1;
  const g = wrongGuess(p.code, p.colours);
  state.guesses.push(guessWith(p.code, g));
  state.hints.push(2);
  state.elapsed = 1234;

  const restored = M.deserialize(M.serialize(p, state));
  assert(restored, 'restored');
  eq(restored.puzzle.difficulty, p.difficulty, 'difficulty');
  eq(restored.puzzle.colours, p.colours, 'colours');
  eq(restored.puzzle.code.join(','), p.code.join(','), 'code');
  eq(restored.state.current.join(','), state.current.join(','), 'current');
  eq(JSON.stringify(restored.state.guesses), JSON.stringify(state.guesses), 'guesses');
  eq(restored.state.hints.join(','), '2', 'hints');
  eq(restored.state.elapsed, 1234, 'elapsed');

  eq(M.deserialize(null), null, 'null');
  eq(M.deserialize('{'), null, 'bad json');
  eq(M.deserialize(JSON.stringify({ version: 2, puzzle: p, state })), null, 'other version');

  const unknownDifficulty = JSON.parse(M.serialize(p, state));
  unknownDifficulty.puzzle.difficulty = 'easy';
  eq(M.deserialize(JSON.stringify(unknownDifficulty)), null, 'unknown difficulty');

  const badColours = JSON.parse(M.serialize(p, state));
  badColours.puzzle.colours = 9;
  eq(M.deserialize(JSON.stringify(badColours)), null, 'colour count not offered');

  const shortCode = JSON.parse(M.serialize(p, state));
  shortCode.puzzle.code.pop();
  eq(M.deserialize(JSON.stringify(shortCode)), null, 'short code');

  const outOfRange = JSON.parse(M.serialize(p, state));
  outOfRange.puzzle.code[0] = p.colours;
  eq(M.deserialize(JSON.stringify(outOfRange)), null, 'code colour out of range');

  const badCurrent = JSON.parse(M.serialize(p, state));
  badCurrent.state.current[1] = -2;
  eq(M.deserialize(JSON.stringify(badCurrent)), null, 'current out of range');

  const tooMany = JSON.parse(M.serialize(p, state));
  tooMany.state.guesses = [];
  for (let i = 0; i < TURNS + 1; i++) tooMany.state.guesses.push(guessWith(p.code, g));
  tooMany.state.current = [EMPTY, EMPTY, EMPTY, EMPTY];
  eq(M.deserialize(JSON.stringify(tooMany)), null, 'too many guesses');

  const tampered = JSON.parse(M.serialize(p, state));
  tampered.state.guesses[0].exact = (tampered.state.guesses[0].exact + 1) % 5;
  eq(M.deserialize(JSON.stringify(tampered)), null, 'tampered feedback');

  const badGuess = JSON.parse(M.serialize(p, state));
  badGuess.state.guesses[0].guess[0] = p.colours;
  eq(M.deserialize(JSON.stringify(badGuess)), null, 'guess colour out of range');

  const duplicateHint = JSON.parse(M.serialize(p, state));
  duplicateHint.state.hints = [1, 1];
  eq(M.deserialize(JSON.stringify(duplicateHint)), null, 'duplicate hint');

  const badHint = JSON.parse(M.serialize(p, state));
  badHint.state.hints = [4];
  eq(M.deserialize(JSON.stringify(badHint)), null, 'hint out of range');

  const badElapsed = JSON.parse(M.serialize(p, state));
  badElapsed.state.elapsed = -5;
  eq(M.deserialize(JSON.stringify(badElapsed)), null, 'negative elapsed');
  badElapsed.state.elapsed = 1.5;
  eq(M.deserialize(JSON.stringify(badElapsed)), null, 'fractional elapsed');

  const winState = M.freshState();
  const winning = p.code.slice();
  winState.guesses.push(guessWith(p.code, winning));
  winState.guesses.push(guessWith(p.code, g));
  eq(M.deserialize(M.serialize(p, winState)), null, 'guess after a win rejected');

  const overWithCurrent = M.freshState();
  overWithCurrent.guesses.push(guessWith(p.code, winning));
  overWithCurrent.current[0] = 0;
  eq(M.deserialize(M.serialize(p, overWithCurrent)), null, 'current row on a finished game rejected');
});

test('best guesses keep only real difficulty and colour keys', () => {
  eq(M.bestKey('hard', 6), 'hard/6', 'key');
  for (const difficulty of Object.keys(DIFFICULTIES)) {
    for (const colours of COLOURS) {
      assert(M.isBestKey(M.bestKey(difficulty, colours)), `${difficulty}/${colours} is valid`);
    }
  }
  assert(!M.isBestKey('easy/6'), 'easy/6 is not');
  assert(!M.isBestKey('normal/9'), 'normal/9 is not');
  assert(!M.isBestKey('normal/3'), 'normal/3 is not');

  const good = M.deserializeBest(JSON.stringify({ 'normal/6': 4, 'hard/8': TURNS }));
  eq(good['normal/6'], 4, 'kept');
  eq(good['hard/8'], TURNS, 'max turns kept');
  eq(Object.keys(M.deserializeBest(JSON.stringify({ 'normal/6': 0 }))).length, 0, 'zero rejected');
  eq(Object.keys(M.deserializeBest(JSON.stringify({ 'normal/6': TURNS + 1 }))).length, 0, 'too high rejected');
  eq(Object.keys(M.deserializeBest(JSON.stringify({ 'normal/6': 1.5 }))).length, 0, 'fraction rejected');
  eq(Object.keys(M.deserializeBest(JSON.stringify({ 'normal/9': 4 }))).length, 0, 'bad key rejected');
  eq(Object.keys(M.deserializeBest('[]')).length, 0, 'list rejected');
  eq(Object.keys(M.deserializeBest('nope')).length, 0, 'garbage rejected');

  eq(M.formatTime(65000), '1:05', 'format');
  eq(M.formatTime(3661000), '1:01:01', 'hours');
});

console.log(`\n${count - failures}/${count} passed`);
if (failures) process.exit(1);
