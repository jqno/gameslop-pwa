import K from './kuromasu.mjs';

const { EMPTY, WHITE, BLACK, DIFFICULTIES } = K;
const SAMPLES = Number(process.env.SAMPLES || 2);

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

function blanks(size) {
  return new Array(size * size).fill(-1);
}

function makePuzzle(size, cluePositions, solution) {
  const clues = blanks(size);
  for (const [idx, value] of cluePositions) clues[idx] = value;
  const puzzle = { size, difficulty: 'easy', clues, solution };
  assert(K.validSolution(puzzle, solution), 'hand-made solution should be valid');
  return puzzle;
}

const rand = K.rng(23);
const puzzles = [];
for (const key of Object.keys(DIFFICULTIES)) {
  for (const size of K.SIZES) {
    for (let k = 0; k < SAMPLES; k++) puzzles.push(K.generate(key, size, rand));
  }
}

console.log(`kuromasu — ${SAMPLES} puzzles per difficulty and size\n`);

test('generated solutions keep every rule', () => {
  for (const p of puzzles) {
    assert(K.validSolution(p, p.solution), `${p.difficulty} ${p.size} solution`);
  }
});

test('every generated puzzle is solved by its difficulty from empty', () => {
  for (const p of puzzles) {
    const solved = K.solveLogically(p, K.initialStatus(p), DIFFICULTIES[p.difficulty], null);
    assert(solved, `${p.difficulty} ${p.size} contradiction`);
    assert(K.isFull(p, solved), `${p.difficulty} ${p.size} not fully solved`);
    assert(K.matchesSolution(p, solved), `${p.difficulty} ${p.size} reached a different solution`);
  }
});

test('solver deductions never contradict the solution and name a reason', () => {
  for (const p of puzzles) {
    const steps = [];
    const solved = K.solveLogically(p, K.initialStatus(p), DIFFICULTIES[p.difficulty], steps);
    assert(solved, 'solved');
    for (const step of steps) {
      assert(p.clues[step.idx] < 0, 'never marks a clue');
      const want = p.solution[step.idx] === 1 ? BLACK : WHITE;
      eq(step.value, want, `cell ${step.idx} of ${p.difficulty} ${p.size}`);
      assert(typeof step.technique === 'string' && step.technique.length > 0, 'has a reason');
    }
  }
});

test('a clue that sees every cell reaching it forces them all white', () => {
  const size = 4;
  const solution = new Array(size * size).fill(0);
  const p = makePuzzle(size, [[0, 7]], solution);
  const status = K.solveLogically(p, K.initialStatus(p), DIFFICULTIES.easy, null);
  assert(status, 'solved');
  for (let c = 1; c < size; c++) eq(status[c], WHITE, `row cell ${c}`);
  for (let r = 1; r < size; r++) eq(status[r * size], WHITE, `column cell ${r}`);
});

test('a clue already seeing its whole number forces the next unknown in each ray black', () => {
  const size = 4;
  const solution = new Array(size * size).fill(0);
  solution[1] = 1; /* (0,1) black blocks the row */
  solution[2 * size] = 1; /* (2,0) black blocks the column */
  const p = makePuzzle(size, [[0, 2]], solution);
  const status = K.initialStatus(p);
  status[size] = WHITE; /* (1,0) is known white, giving the clue its second visible cell */
  const solved = K.solveLogically(p, status, DIFFICULTIES.easy, null);
  assert(solved, 'solved');
  eq(solved[1], BLACK, 'cells right of the clue');
  eq(solved[2 * size], BLACK, 'cell further down the column');
});

test('a black cell forces its neighbours white and touching blacks contradict', () => {
  const size = 4;
  const p = makePuzzle(size, [[0, 7]], new Array(size * size).fill(0));
  const status = K.initialStatus(p);
  status[5] = BLACK;
  const result = K.solveLogically(p, status, DIFFICULTIES.easy, null);
  assert(result, 'a single black cell is fine');
  eq(result[5 - size], WHITE, 'above');
  eq(result[5 + size], WHITE, 'below');
  eq(result[4], WHITE, 'left');
  eq(result[6], WHITE, 'right');
  const bad = K.initialStatus(p);
  bad[5] = BLACK;
  bad[6] = BLACK;
  eq(K.solveLogically(p, bad, DIFFICULTIES.easy, null), null, 'touching blacks');
});

test('connectivity forces a bridging cell white, and easy does not', () => {
  const size = 3;
  const clues = blanks(size);
  const puzzle = { size, difficulty: 'medium', clues, solution: new Array(9).fill(0) };
  const status = new Array(9).fill(WHITE);
  [0, 2, 6, 8].forEach((i) => { status[i] = BLACK; });
  status[4] = EMPTY;
  const easy = K.solveLogically(puzzle, status.slice(), DIFFICULTIES.easy, null);
  assert(easy, 'easy does not contradict');
  eq(easy[4], EMPTY, 'easy leaves the centre undecided');
  const medium = K.solveLogically(puzzle, status.slice(), DIFFICULTIES.medium, null);
  assert(medium, 'medium does not contradict');
  eq(medium[4], WHITE, 'medium sees the centre bridges the whites');
});

test('conflicts flag touching blacks and impossible clues', () => {
  const size = 4;
  const allWhite = makePuzzle(size, [[0, 7]], new Array(size * size).fill(0));
  const values = new Array(size * size).fill(EMPTY);
  values[5] = BLACK;
  values[6] = BLACK;
  const touching = K.conflicts(allWhite, values);
  assert(touching.includes(5) && touching.includes(6), 'touching black pair flagged');

  const blocked = new Array(size * size).fill(EMPTY);
  blocked[1] = BLACK;
  assert(K.conflicts(allWhite, blocked).includes(0), 'a clue blocked below its number is flagged');

  const solution = new Array(size * size).fill(0);
  solution[1] = 1;
  solution[2 * size] = 1;
  const corner = makePuzzle(size, [[0, 2]], solution);
  const over = new Array(size * size).fill(EMPTY);
  over[1] = WHITE;
  over[size] = WHITE;
  const flagged = K.conflicts(corner, over);
  assert(flagged.includes(0), 'a clue already seeing too many whites is flagged');
});

test('tapping cycles empty, white dot, black', () => {
  eq(K.cycle(EMPTY), WHITE, 'empty becomes a white dot');
  eq(K.cycle(WHITE), BLACK, 'white dot becomes black');
  eq(K.cycle(BLACK), EMPTY, 'black clears');
});

test('solved requires the black cells and rejects wrong marks', () => {
  const p = puzzles[0];
  const values = new Array(p.size * p.size).fill(EMPTY);
  assert(!K.isSolved(p, values), 'empty board is not solved');
  for (let i = 0; i < values.length; i++) {
    if (p.clues[i] < 0 && p.solution[i] === 1) values[i] = BLACK;
  }
  assert(K.isSolved(p, values), 'all black cells shaded, white cells left empty');
  const wrong = values.slice();
  const white = p.solution.findIndex((v) => v === 0);
  wrong[white] = BLACK;
  assert(!K.isSolved(p, wrong), 'extra black cell is not solved');
  const whiteMark = values.slice();
  const black = p.solution.findIndex((v) => v === 1);
  whiteMark[black] = WHITE;
  assert(!K.isSolved(p, whiteMark), 'white mark on a black cell is not solved');
});

test('state round-trips and bad data is rejected', () => {
  const p = puzzles[0];
  const cell = p.clues.findIndex((v) => v < 0);
  const state = K.freshState(p);
  state.values[cell] = BLACK;
  state.undo.push([{ idx: cell, value: EMPTY }]);
  state.hints.push('cell:' + cell);
  state.elapsed = 1234;
  const restored = K.deserialize(K.serialize(p, state));
  assert(restored, 'restored');
  eq(restored.puzzle.size, p.size, 'size');
  eq(restored.puzzle.clues.join(','), p.clues.join(','), 'clues');
  eq(restored.state.values[cell], BLACK, 'values');
  eq(restored.state.elapsed, 1234, 'elapsed');

  eq(K.deserialize(null), null, 'null');
  eq(K.deserialize('{'), null, 'bad json');
  const forged = JSON.parse(K.serialize(p, state));
  forged.puzzle.clues[0] = 99;
  eq(K.deserialize(JSON.stringify(forged)), null, 'bad clue number');
  const badSolution = JSON.parse(K.serialize(p, state));
  badSolution.puzzle.solution = badSolution.puzzle.solution.map((v) => 1);
  eq(K.deserialize(JSON.stringify(badSolution)), null, 'all-black solution');
  const clueOnBlack = JSON.parse(K.serialize(p, state));
  const black = p.solution.findIndex((v) => v === 1);
  if (black >= 0) {
    clueOnBlack.puzzle.clues[black] = 2;
    eq(K.deserialize(JSON.stringify(clueOnBlack)), null, 'clue on a black cell');
  }
  const onClue = JSON.parse(K.serialize(p, state));
  const clueIdx = p.clues.findIndex((v) => v >= 0);
  onClue.state.values[clueIdx] = BLACK;
  eq(K.deserialize(JSON.stringify(onClue)), null, 'mark on a clue cell');
  const badUndo = JSON.parse(K.serialize(p, state));
  badUndo.state.undo = [[{ idx: clueIdx, value: EMPTY }]];
  eq(K.deserialize(JSON.stringify(badUndo)), null, 'undo on a clue cell');
  const badValue = JSON.parse(K.serialize(p, state));
  badValue.state.values[cell] = 9;
  eq(K.deserialize(JSON.stringify(badValue)), null, 'value out of range');
});

test('best times keep only real difficulty and size keys', () => {
  eq(K.bestKey('hard', 8), 'hard/8', 'key');
  assert(K.isBestKey('easy/6'), 'easy/6 is valid');
  assert(!K.isBestKey('easy/5'), 'easy/5 is not');
  assert(!K.isBestKey('nope/6'), 'nope is not');
  eq(K.formatTime(65000), '1:05', 'format');
  eq(K.formatTime(3661000), '1:01:01', 'hours');
  const best = K.deserializeBest(JSON.stringify({ 'easy/6': 1000 }));
  eq(best['easy/6'], 1000, 'kept');
  eq(Object.keys(K.deserializeBest(JSON.stringify({ 'easy/5': 1 }))).length, 0, 'rejected');
});

console.log(`\n${count - failures}/${count} passed`);
if (failures) process.exit(1);
