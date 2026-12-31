import L from './lightsup.mjs';

const { DIFFICULTIES, EMPTY, BULB, CROSS } = L;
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

function makePuzzle(size, walls, bulbs) {
  const total = size * size;
  const black = new Array(total).fill(0);
  const clues = new Array(total).fill(-1);
  const solution = new Array(total).fill(0);
  for (const [r, c, clue] of walls) {
    black[r * size + c] = 1;
    clues[r * size + c] = clue === undefined ? -1 : clue;
  }
  for (const [r, c] of bulbs) solution[r * size + c] = 1;
  const puzzle = { size, difficulty: 'medium', black, clues, solution };
  assert(L.validSolution(puzzle, solution), 'hand-made puzzle should be valid');
  return puzzle;
}

function rawPuzzle(size, walls, bulbs) {
  const total = size * size;
  const black = new Array(total).fill(0);
  const clues = new Array(total).fill(-1);
  const solution = new Array(total).fill(0);
  for (const [r, c, clue] of walls) {
    black[r * size + c] = 1;
    clues[r * size + c] = clue === undefined ? -1 : clue;
  }
  for (const [r, c] of bulbs) solution[r * size + c] = 1;
  return { size, difficulty: 'medium', black, clues, solution };
}

function solvedBy(puzzle, key) {
  const result = L.solveLogically(puzzle, null, DIFFICULTIES[key], null);
  return !!result && L.isComplete(puzzle, result);
}

function solutionKey(solution) {
  return solution.join('');
}

const rand = L.rng(23);
const puzzles = [];
for (const key of Object.keys(DIFFICULTIES)) {
  for (const size of L.SIZES) {
    for (let k = 0; k < SAMPLES; k++) puzzles.push(L.generate(key, size, rand));
  }
}

console.log(`lightsup — ${SAMPLES} puzzles per difficulty and size\n`);

test('generated solutions satisfy every Lights Up rule', () => {
  for (const p of puzzles) {
    assert(L.validWalls(p), `${p.difficulty} ${p.size} walls`);
    assert(L.validSolution(p, p.solution), `${p.difficulty} ${p.size} solution`);
    let bulbs = 0;
    for (let i = 0; i < p.solution.length; i++) {
      if (p.black[i] === 1) assert(p.solution[i] === 0, `${p.difficulty} ${p.size} bulb on a wall`);
      if (p.solution[i] === 1) bulbs++;
    }
    assert(bulbs > 0, `${p.difficulty} ${p.size} has bulbs`);
  }
});

test('every generated puzzle has exactly one solution', () => {
  for (const p of puzzles) {
    const sols = L.countSolutions(p, 2);
    eq(sols.length, 1, `${p.difficulty} ${p.size} solution count`);
    assert(L.validSolution(p, sols[0]), `${p.difficulty} ${p.size} counted solution is legal`);
    eq(solutionKey(sols[0]), solutionKey(p.solution), `${p.difficulty} ${p.size} solution matches`);
  }
});

test('every generated puzzle is solved by its difficulty from empty', () => {
  for (const p of puzzles) {
    const steps = [];
    const result = L.solveLogically(p, null, DIFFICULTIES[p.difficulty], steps);
    assert(result, `${p.difficulty} ${p.size} contradiction`);
    assert(L.isComplete(p, result), `${p.difficulty} ${p.size} not fully solved`);
    const solution = L.solvedSolution(result);
    assert(L.validSolution(p, solution), `${p.difficulty} ${p.size} invalid result`);
    eq(solutionKey(solution), solutionKey(p.solution), `${p.difficulty} ${p.size} reached different solution`);
  }
});

test('solver deductions agree with the solution and name a reason', () => {
  for (const p of puzzles) {
    const steps = [];
    const result = L.solveLogically(p, null, DIFFICULTIES[p.difficulty], steps);
    assert(result && L.isComplete(p, result), 'solved');
    for (const step of steps) {
      const want = p.solution[step.idx] === 1;
      if (step.value === BULB) assert(want, `bulb at ${step.idx} is not in the solution`);
      else assert(!want, `cross at ${step.idx} is a solution bulb`);
      assert(typeof step.why === 'string' && step.why.length > 0, 'has a reason');
    }
  }
});

test('harder generated puzzles need the extra deductions', () => {
  const medium = puzzles.filter((p) => p.difficulty === 'medium');
  const hard = puzzles.filter((p) => p.difficulty === 'hard');
  for (const p of medium) {
    assert(!solvedBy(p, 'easy'), `medium ${p.size} should not fall to easy rules`);
  }
  for (const p of hard) {
    assert(!solvedBy(p, 'medium'), `hard ${p.size} should not fall to medium rules`);
    assert(!solvedBy(p, 'easy'), `hard ${p.size} should not fall to easy rules`);
  }
});

test('medium puzzles use lighting coverage and hard puzzles use probing', () => {
  const medium = puzzles.find((p) => p.difficulty === 'medium');
  const msteps = [];
  L.solveLogically(medium, null, DIFFICULTIES.medium, msteps);
  assert(msteps.some((s) => /must be lit|only spot/.test(s.why)), 'medium uses a coverage reason');

  const hard = puzzles.find((p) => p.difficulty === 'hard');
  const hsteps = [];
  L.solveLogically(hard, null, DIFFICULTIES.hard, hsteps);
  assert(hsteps.some((s) => /impossible/.test(s.why)), 'hard uses a probe reason');
});

test('a numbered wall forces its adjacent bulbs and forbids conflicts', () => {
  const p = makePuzzle(3, [[1, 1, 4]], [[0, 1], [1, 0], [1, 2], [2, 1]]);
  const steps = [];
  const result = L.solveLogically(p, null, DIFFICULTIES.easy, steps);
  assert(L.isComplete(p, result), 'easy should solve the four-way clue');
  eq(solutionKey(L.solvedSolution(result)), solutionKey(p.solution), 'same solution');
  eq(L.countSolutions(p, 2).length, 1, 'unique solution');

  const missing = p.solution.slice();
  missing[1] = 0;
  assert(!L.validSolution(p, missing), 'missing an adjacent bulb is rejected');
  const extra = p.solution.slice();
  extra[0] = 1;
  assert(!L.validSolution(p, extra), 'a bulb seeing another bulb is rejected');
  const onWall = p.solution.slice();
  onWall[4] = 1;
  assert(!L.validSolution(p, onWall), 'a bulb on a wall is rejected');
});

test('every white cell must be lit and bulbs cannot see each other', () => {
  const dark = rawPuzzle(3, [[1, 1, -1]], [[0, 0]]);
  assert(!L.validSolution(dark, dark.solution), 'unlit cells are rejected');

  const seeing = rawPuzzle(3, [], [[0, 0], [0, 2]]);
  assert(!L.validSolution(seeing, seeing.solution), 'two bulbs in one row are rejected');

  const blocked = rawPuzzle(3, [
    [0, 1, -1], [1, 0, -1], [1, 1, -1], [1, 2, -1], [2, 0, -1], [2, 1, -1], [2, 2, -1]
  ], [[0, 0], [0, 2]]);
  assert(L.validSolution(blocked, blocked.solution), 'a wall between bulbs lets both stay');
});

test('coverage forces the only bulb that can light a cell', () => {
  const size = 3;
  const black = new Array(size * size).fill(1);
  black[4] = 0;
  const clues = new Array(size * size).fill(-1);
  const solution = new Array(size * size).fill(0);
  solution[4] = 1;
  const p = { size, difficulty: 'medium', black, clues, solution };
  assert(L.validWalls(p), 'valid single-cell board');
  assert(L.validSolution(p, solution), 'the cell needs its own bulb');

  const easy = L.solveLogically(p, null, DIFFICULTIES.easy, null);
  assert(easy && !L.isComplete(p, easy), 'easy lighting rules leave the cell undecided');
  const medium = L.solveLogically(p, null, DIFFICULTIES.medium, null);
  assert(medium && L.isComplete(p, medium), 'coverage places the bulb');
  eq(solutionKey(L.solvedSolution(medium)), solutionKey(solution), 'coverage finds the solution');
});

test('a tap cycles empty to bulb to cross and back', () => {
  eq(L.cycle(EMPTY), BULB, 'empty -> bulb');
  eq(L.cycle(BULB), CROSS, 'bulb -> cross');
  eq(L.cycle(CROSS), EMPTY, 'cross -> empty');
});

test('wrong marks, solved state and lit cells follow the board', () => {
  const p = makePuzzle(3, [[1, 1, 4]], [[0, 1], [1, 0], [1, 2], [2, 1]]);
  const values = new Array(9).fill(EMPTY);
  values[0] = BULB;
  values[1] = CROSS;
  eq(L.wrongCells(p, values).sort((a, b) => a - b).join(','), '0,1', 'wrong bulb and wrong cross');

  const full = new Array(9).fill(EMPTY);
  for (let i = 0; i < p.solution.length; i++) {
    if (p.solution[i] === 1) full[i] = BULB;
  }
  assert(L.isSolved(p, full), 'correct bulbs solve the board');
  eq(L.wrongCells(p, full).length, 0, 'no wrong marks');
  const withCross = full.slice();
  withCross[0] = CROSS;
  assert(L.isSolved(p, withCross), 'a cross on a non-bulb cell is fine');
  const missing = full.slice();
  missing[1] = CROSS;
  assert(!L.isSolved(p, missing), 'crossing out a needed bulb is not solved');

  const litValues = new Array(9).fill(EMPTY);
  litValues[1] = BULB;
  const lit = L.litCells(p, litValues);
  assert(lit[0] && lit[1] && lit[2], 'bulb lights its row');
  assert(!lit[4], 'wall stops the light');
  assert(!lit[7], 'wall blocks downward light');
});

test('walls and clues reject impossible shapes', () => {
  const base = rawPuzzle(3, [], []);
  assert(L.validWalls(base), 'empty board is structurally valid');

  const badBlack = rawPuzzle(3, [], []);
  badBlack.black[0] = 2;
  assert(!L.validWalls(badBlack), 'black must be 0 or 1');

  const clueOnWhite = rawPuzzle(3, [], []);
  clueOnWhite.clues[0] = 1;
  assert(!L.validWalls(clueOnWhite), 'a white cell cannot hold a clue');

  const tooMany = rawPuzzle(3, [[0, 0, 3]], []);
  assert(!L.validWalls(tooMany), 'a corner has only two neighbours');

  const allWalls = rawPuzzle(3, [], []);
  allWalls.black.fill(1);
  assert(!L.validWalls(allWalls), 'a board with no white cells is rejected');
});

test('state round-trips and bad saved data is rejected', () => {
  const p = puzzles[0];
  const state = L.freshState(p);
  const bulbAt = p.solution.indexOf(1);
  const crossAt = p.solution.indexOf(0);
  state.values[bulbAt] = BULB;
  state.values[crossAt] = CROSS;
  state.undo.push(L.freshState(p).values);
  state.undo.push(state.values.slice());
  state.hints.push('cell:' + bulbAt + ':1');
  state.elapsed = 1234;

  const restored = L.deserialize(L.serialize(p, state));
  assert(restored, 'restored');
  eq(restored.puzzle.size, p.size, 'size');
  eq(restored.puzzle.black.join(''), p.black.join(''), 'walls');
  eq(restored.puzzle.clues.join(','), p.clues.join(','), 'clues');
  eq(solutionKey(restored.puzzle.solution), solutionKey(p.solution), 'solution');
  eq(restored.state.values.join(','), state.values.join(','), 'values');
  eq(restored.state.undo.length, 2, 'undo');
  eq(restored.state.hints.length, 1, 'hints');
  eq(restored.state.elapsed, 1234, 'elapsed');

  eq(L.deserialize(null), null, 'null');
  eq(L.deserialize('{'), null, 'bad json');

  const forgedClue = JSON.parse(L.serialize(p, state));
  forgedClue.puzzle.clues[bulbAt] = 5;
  eq(L.deserialize(JSON.stringify(forgedClue)), null, 'bad clue number');

  const badSize = JSON.parse(L.serialize(p, state));
  badSize.puzzle.size = 6;
  eq(L.deserialize(JSON.stringify(badSize)), null, 'unsupported size');

  const badDiff = JSON.parse(L.serialize(p, state));
  badDiff.puzzle.difficulty = 'nope';
  eq(L.deserialize(JSON.stringify(badDiff)), null, 'unknown difficulty');

  const badSolution = JSON.parse(L.serialize(p, state));
  badSolution.puzzle.solution[bulbAt] = 0;
  eq(L.deserialize(JSON.stringify(badSolution)), null, 'incomplete solution');

  const wallValue = JSON.parse(L.serialize(p, state));
  const wallAt = p.black.indexOf(1);
  wallValue.state.values[wallAt] = BULB;
  eq(L.deserialize(JSON.stringify(wallValue)), null, 'mark on a wall');

  const badValue = JSON.parse(L.serialize(p, state));
  badValue.state.values[bulbAt] = 9;
  eq(L.deserialize(JSON.stringify(badValue)), null, 'bad cell value');

  const badUndo = JSON.parse(L.serialize(p, state));
  badUndo.state.undo = [[1, 2, 3]];
  eq(L.deserialize(JSON.stringify(badUndo)), null, 'bad undo snapshot');

  const badHints = JSON.parse(L.serialize(p, state));
  badHints.state.hints = [42];
  eq(L.deserialize(JSON.stringify(badHints)), null, 'bad hints');

  const badElapsed = JSON.parse(L.serialize(p, state));
  badElapsed.state.elapsed = -1;
  eq(L.deserialize(JSON.stringify(badElapsed)), null, 'negative elapsed');
});

test('best times keep only real difficulty and size keys', () => {
  eq(L.bestKey('hard', 9), 'hard/9', 'key');
  assert(L.isBestKey('easy/5'), 'easy/5 is valid');
  assert(!L.isBestKey('easy/6'), 'easy/6 is not');
  assert(!L.isBestKey('nope/7'), 'nope is not');
  eq(L.formatTime(65000), '1:05', 'format');
  eq(L.formatTime(3661000), '1:01:01', 'hours');
  const best = L.deserializeBest(JSON.stringify({ 'easy/5': 1000 }));
  eq(best['easy/5'], 1000, 'kept');
  eq(Object.keys(L.deserializeBest(JSON.stringify({ 'easy/6': 1 }))).length, 0, 'rejected');
});

console.log(`\n${count - failures}/${count} passed`);
if (failures) process.exit(1);
