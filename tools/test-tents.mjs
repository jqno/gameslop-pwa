import T from './tents.mjs';

const { EMPTY, TENT, GRASS, DIFFICULTIES } = T;
const SAMPLES = Number(process.env.SAMPLES || 4);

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

/* Builds a valid puzzle by hand from clues, trees ('T') and tents ('t'). */
function make(rows, cols, trees, solution) {
  const size = rows.length;
  const treeArr = trees.join('').split('').map((ch) => ch === 'T');
  const sol = solution.join('').split('').map((ch) => (ch === 't' ? 1 : 0));
  const puzzle = { size, difficulty: 'hard', trees: treeArr, rowClues: rows, colClues: cols, solution: sol };
  assert(T.validSolution(puzzle, sol.map((v) => v === 1)), 'hand-made solution should be valid');
  return puzzle;
}

const rand = T.rng(11);
const puzzles = [];
for (const key of Object.keys(DIFFICULTIES)) {
  for (const size of T.SIZES) {
    for (let k = 0; k < SAMPLES; k++) puzzles.push(T.generate(key, size, rand));
  }
}

console.log(`tents — ${SAMPLES} puzzles per difficulty and size\n`);

test('generated solutions keep every rule', () => {
  for (const p of puzzles) {
    assert(T.validSolution(p, p.solution.map((v) => v === 1)), `${p.difficulty} ${p.size} solution`);
  }
});

test('every generated puzzle is solved by its difficulty from empty', () => {
  for (const p of puzzles) {
    const solved = T.solveLogically(p, T.initialStatus(p), DIFFICULTIES[p.difficulty], null);
    assert(solved, `${p.difficulty} ${p.size} contradiction`);
    assert(T.isFull(p, solved), `${p.difficulty} ${p.size} not fully solved`);
    for (let i = 0; i < solved.length; i++) {
      if (p.trees[i]) continue;
      eq(solved[i] === TENT ? 1 : 0, p.solution[i], `cell ${i} of ${p.difficulty} ${p.size}`);
    }
  }
});

test('solver deductions never mark a grass cell or miss a tent', () => {
  for (const p of puzzles) {
    const steps = [];
    const solved = T.solveLogically(p, T.initialStatus(p), DIFFICULTIES[p.difficulty], steps);
    assert(solved, 'solved');
    for (const step of steps) {
      assert(!p.trees[step.idx], 'never marks a tree');
      if (step.value === TENT) eq(p.solution[step.idx], 1, `tent at ${step.idx}`);
      if (step.value === GRASS) eq(p.solution[step.idx], 0, `grass at ${step.idx}`);
      assert(typeof step.technique === 'string' && step.technique.length > 0, 'has a reason');
    }
  }
});

test('a tree with one spot left forces a tent, and the rest follows', () => {
  const p = make(
    [0, 1, 0, 0],
    [1, 0, 0, 0],
    ['T...', '....', '....', '....'],
    ['....', 't...', '....', '....']
  );
  const steps = [];
  const solved = T.solveLogically(p, T.initialStatus(p), DIFFICULTIES.easy, steps);
  assert(solved, 'solved');
  eq(solved[4], TENT, 'tent below the tree');
  assert(T.isFull(p, solved), 'full');
  assert(steps.some((s) => s.idx === 4 && s.value === TENT), 'recorded the tent step');
});

test('cells without exactly one tree next to them start as grass', () => {
  const p = {
    size: 3, difficulty: 'easy',
    trees: [false, true, false, true, false, false, false, false, false],
    rowClues: [0, 0, 0], colClues: [0, 0, 0],
    solution: new Array(9).fill(0)
  };
  const status = T.initialStatus(p);
  eq(status[0], GRASS, 'cell next to two trees is grass');
  eq(status[4], GRASS, 'cell next to no tree is grass');
  eq(status[1], GRASS, 'tree cell is grass');
});

test('line counting rules out cells that cannot serve forced trees', () => {
  const size = 4;
  const trees = new Array(16).fill(false);
  trees[1 * size + 1] = true; /* A at (1,1) */
  trees[2 * size + 3] = true; /* B at (2,3) */
  const puzzle = {
    size, difficulty: 'medium', trees,
    rowClues: [0, 1, 1, 1],
    colClues: [2, 0, 1, 1],
    solution: new Array(16).fill(0)
  };
  /* A status where every easy rule has already run dry, with A's only
   * candidates in row 1 and B also having one candidate there. */
  const status = new Array(16).fill(GRASS);
  [4, 6, 7, 8, 10, 12, 15].forEach((i) => { status[i] = EMPTY; });
  const easy = T.solveLogically(puzzle, status, DIFFICULTIES.easy, null);
  assert(easy, 'easy does not hit a contradiction');
  eq(easy[7], EMPTY, 'easy leaves (1,3) undecided');
  const medium = T.solveLogically(puzzle, status, DIFFICULTIES.medium, null);
  assert(medium, 'medium does not hit a contradiction');
  eq(medium[7], GRASS, 'medium rules out (1,3)');
});

test('conflicts flags touching tents and overfull lines', () => {
  const p = make(
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    ['T...', '....', '....', '....'],
    ['.t..', '....', '....', '....']
  );
  const values = new Array(16).fill(EMPTY);
  values[1] = TENT;
  eq(T.conflicts(p, values).length, 0, 'a legal tent');
  values[5] = TENT;
  const bad = T.conflicts(p, values);
  assert(bad.includes(1) && bad.includes(5), 'touching pair flagged');

  const over = new Array(16).fill(EMPTY);
  over[1] = TENT;
  over[3] = TENT;
  const full = T.conflicts(p, over);
  assert(full.includes(1) && full.includes(3), 'row over its clue flagged');
});

test('tapping cycles empty, no-tent, tent', () => {
  eq(T.cycle(EMPTY), GRASS, 'empty becomes no-tent mark');
  eq(T.cycle(GRASS), TENT, 'no-tent mark becomes a tent');
  eq(T.cycle(TENT), EMPTY, 'tent clears');
});

test('state round-trips and bad data is rejected', () => {
  const p = puzzles[0];
  const open = p.trees.map((t, i) => (t ? -1 : i)).filter((i) => i >= 0);
  const cell = open[0];
  const state = T.freshState(p);
  state.values[cell] = TENT;
  state.undo.push([{ idx: cell, value: EMPTY }]);
  state.hints.push('cell:' + cell);
  state.elapsed = 1234;
  const restored = T.deserialize(T.serialize(p, state));
  assert(restored, 'restored');
  eq(restored.puzzle.size, p.size, 'size');
  eq(restored.state.values[cell], TENT, 'values');
  eq(restored.state.elapsed, 1234, 'elapsed');

  eq(T.deserialize(null), null, 'null');
  eq(T.deserialize('{'), null, 'bad json');
  eq(T.deserialize(JSON.stringify({ version: 1, puzzle: p, state: { values: 'x' } })), null, 'bad values');
  const forged = JSON.parse(T.serialize(p, state));
  forged.puzzle.rowClues[0] = 99;
  eq(T.deserialize(JSON.stringify(forged)), null, 'bad clues');
  const badTree = JSON.parse(T.serialize(p, state));
  const treeIdx = p.trees.indexOf(true);
  badTree.state.values[treeIdx] = TENT;
  eq(T.deserialize(JSON.stringify(badTree)), null, 'tent on a tree');
});

test('best times keep only real difficulty and size keys', () => {
  eq(T.bestKey('hard', 8), 'hard/8', 'key');
  assert(T.isBestKey('easy/6'), 'easy/6 is valid');
  assert(!T.isBestKey('easy/5'), 'easy/5 is not');
  assert(!T.isBestKey('nope/6'), 'nope is not');
  eq(T.formatTime(65000), '1:05', 'format');
  eq(T.formatTime(3661000), '1:01:01', 'hours');
  const best = T.deserializeBest(JSON.stringify({ 'easy/6': 1000 }));
  eq(best['easy/6'], 1000, 'kept');
  eq(Object.keys(T.deserializeBest(JSON.stringify({ 'easy/5': 1 }))).length, 0, 'rejected');
});

console.log(`\n${count - failures}/${count} passed`);
if (failures) process.exit(1);
