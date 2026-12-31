import B from './bridges.mjs';

const { DIFFICULTIES } = B;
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

function makePuzzle(size, clueList, solution) {
  const clues = new Array(size * size).fill(0);
  for (const [r, c, n] of clueList) clues[r * size + c] = n;
  const puzzle = { size, difficulty: 'medium', clues, solution };
  assert(B.validSolution(puzzle, solution), 'hand-made puzzle should be valid');
  return puzzle;
}

function solvedBy(puzzle, key) {
  const result = B.solveLogically(puzzle, [], DIFFICULTIES[key], null);
  return B.isComplete(puzzle, result);
}

function pairSet(bridges) {
  return bridges
    .map((b) => `${B.bridgeKey(b.a, b.b)}:${b.n}`)
    .sort()
    .join(',');
}

function rawPuzzle(size, clueList) {
  const clues = new Array(size * size).fill(0);
  for (const [r, c, n] of clueList) clues[r * size + c] = n;
  return { size, difficulty: 'medium', clues, solution: [] };
}

const rand = B.rng(23);
const puzzles = [];
for (const key of Object.keys(DIFFICULTIES)) {
  for (const size of B.SIZES) {
    for (let k = 0; k < SAMPLES; k++) puzzles.push(B.generate(key, size, rand));
  }
}

console.log(`bridges — ${SAMPLES} puzzles per difficulty and size\n`);

test('generated solutions satisfy every Bridges rule', () => {
  for (const p of puzzles) {
    assert(B.validClues(p), `${p.difficulty} ${p.size} clues`);
    assert(B.validSolution(p, p.solution), `${p.difficulty} ${p.size} solution`);
    const islands = B.islandList(p);
    const sums = new Array(islands.length).fill(0);
    for (const b of p.solution) {
      assert(b.n === 1 || b.n === 2, `${p.difficulty} ${p.size} bridge count`);
      sums[b.a] += b.n;
      sums[b.b] += b.n;
    }
    for (let i = 0; i < islands.length; i++) {
      assert(sums[i] === islands[i].n, `${p.difficulty} ${p.size} island ${i} degree`);
    }
  }
});

test('every generated puzzle has exactly one solution', () => {
  for (const p of puzzles) {
    const sols = B.countSolutions(p, 2);
    eq(sols.length, 1, `${p.difficulty} ${p.size} solution count`);
    assert(B.validSolution(p, sols[0]), `${p.difficulty} ${p.size} counted solution is legal`);
    eq(pairSet(sols[0]), pairSet(p.solution), `${p.difficulty} ${p.size} solution matches`);
  }
});

test('every generated puzzle is solved by its difficulty from empty', () => {
  for (const p of puzzles) {
    const result = B.solveLogically(p, [], DIFFICULTIES[p.difficulty], null);
    assert(result, `${p.difficulty} ${p.size} contradiction`);
    assert(B.isComplete(p, result), `${p.difficulty} ${p.size} not fully solved`);
    assert(B.validSolution(p, B.solvedBridges(result)), `${p.difficulty} ${p.size} invalid result`);
    eq(pairSet(B.solvedBridges(result)), pairSet(p.solution), `${p.difficulty} ${p.size} reached different solution`);
  }
});

test('solver deductions agree with the solution and name a reason', () => {
  for (const p of puzzles) {
    const steps = [];
    const result = B.solveLogically(p, [], DIFFICULTIES[p.difficulty], steps);
    assert(result && B.isComplete(p, result), 'solved');
    const sol = {};
    for (const b of p.solution) sol[B.bridgeKey(b.a, b.b)] = b.n;
    for (const step of steps) {
      const want = sol[B.bridgeKey(step.a, step.b)];
      if (step.n === 0) {
        assert(want === undefined, `zeroed edge ${B.bridgeKey(step.a, step.b)} is in the solution`);
      } else {
        eq(want, step.n, `step ${B.bridgeKey(step.a, step.b)}`);
      }
      assert(typeof step.why === 'string' && step.why.length > 0, 'has a reason');
    }
  }
});

test('harder generated puzzles need the extra deductions when available', () => {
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

test('easy leaf peeling solves a weighted path, and bridge values cycle 0-1-2-0', () => {
  const p = makePuzzle(5,
    [[0, 0, 1], [0, 2, 2], [0, 4, 1]],
    [{ a: 0, b: 1, n: 1 }, { a: 1, b: 2, n: 1 }]);
  const steps = [];
  const result = B.solveLogically(p, [], DIFFICULTIES.easy, steps);
  assert(B.isComplete(p, result), 'easy should peel from both ends');
  eq(steps.length, 2, 'two bridges forced');
  eq(B.nextBridgeValue(0), 1, 'none to single');
  eq(B.nextBridgeValue(1), 2, 'single to double');
  eq(B.nextBridgeValue(2), 0, 'double to none');
});

test('tap removes a single bridge at a full island, and drag erases bridges', () => {
  eq(B.nextTapValue(0, true), 1, 'none to single');
  eq(B.nextTapValue(1, true), 2, 'single to double when there is room');
  eq(B.nextTapValue(1, false), 0, 'single is removed when the island is full');
  eq(B.nextTapValue(2, true), 0, 'double to none');
  eq(B.nextTapValue(2, false), 0, 'double to none even when full');
  eq(B.nextDragValue(0), 1, 'drag on empty pair draws a single');
  eq(B.nextDragValue(1), 0, 'drag over a single erases it');
  eq(B.nextDragValue(2), 0, 'drag over a double erases it');
});

test('medium bounds cap a bridge by what its island can spare', () => {
  /* A cycle where each corner needs 1: easy has no leaf to peel and
   * leaves the 0..2 domains alone, while bounds rules out doubles. */
  const p = rawPuzzle(5, [[0, 0, 1], [0, 4, 1], [4, 0, 1], [4, 4, 1]]);
  const easy = B.solveLogically(p, [], DIFFICULTIES.easy, null);
  assert(easy, 'easy state exists');
  assert(!B.isComplete(p, easy), 'easy should not finish this cycle');
  for (let i = 0; i < easy.dom.length; i++) {
    assert(easy.dom[i] === 7, `easy leaves domain ${i} alone`);
  }
  const medium = B.solveLogically(p, [], DIFFICULTIES.medium, null);
  assert(medium, 'medium state exists');
  for (let i = 0; i < medium.dom.length; i++) {
    assert((medium.dom[i] & 4) === 0, `double bridge ${i} should be ruled out`);
  }
});

test('medium puzzles use bounds deductions', () => {
  const medium = puzzles.find((p) => p.difficulty === 'medium');
  const steps = [];
  const result = B.solveLogically(medium, [], DIFFICULTIES.medium, steps);
  assert(B.isComplete(medium, result), 'medium solved');
  assert(steps.some((s) => /can only fit|needs \d+ bridges in total/.test(s.why)), 'uses a bounds reason');
});

test('candidate bridges only join visible neighbours with a gap', () => {
  const p = rawPuzzle(5, [[0, 0, 1], [0, 2, 1], [0, 4, 1]]);
  const edges = B.candidateEdges(p);
  eq(edges.length, 2, 'two consecutive pairs, no edge skipping the middle island');
  eq(edges[0].a, 0, 'first left island');
  eq(edges[0].b, 1, 'first right island');
  eq(edges[1].a, 1, 'second left island');
  eq(edges[1].b, 2, 'second right island');

  const adjacent = rawPuzzle(5, [[0, 0, 1], [0, 1, 1]]);
  eq(B.candidateEdges(adjacent).length, 0, 'adjacent islands need an empty cell between them');
});

test('crossing candidate pairs are found and both bridges cannot coexist', () => {
  const p = rawPuzzle(5, [[2, 0, 1], [2, 4, 1], [0, 2, 1], [4, 2, 1]]);
  const edges = B.candidateEdges(p);
  const pairs = B.crossingPairs(edges);
  eq(edges.length, 2, 'two crossing candidates');
  eq(pairs.length, 1, 'one crossing pair');
  const h = edges[pairs[0][0]];
  const v = edges[pairs[0][1]];
  assert(B.validPartial(p, [{ a: h.a, b: h.b, n: 1 }]), 'horizontal alone is fine');
  assert(B.validPartial(p, [{ a: v.a, b: v.b, n: 1 }]), 'vertical alone is fine');
  assert(!B.validPartial(p, [{ a: h.a, b: h.b, n: 1 }, { a: v.a, b: v.b, n: 1 }]), 'crossing bridges rejected');
  eq(B.solveLogically(p, [{ a: h.a, b: h.b, n: 1 }], DIFFICULTIES.easy, null), null,
    'a crossing bridge plus impossible crossings is a contradiction');
});

test('rules reject overfilled clues, duplicates, unknown pairs and disconnected groups', () => {
  const line = makePuzzle(5,
    [[0, 0, 1], [0, 2, 2], [0, 4, 1]],
    [{ a: 0, b: 1, n: 1 }, { a: 1, b: 2, n: 1 }]);
  assert(B.validSolution(line, line.solution), 'line solution valid');
  assert(!B.validPartial(line, [{ a: 0, b: 1, n: 2 }]), 'single clue cannot take a double bridge');
  assert(!B.validPartial(line, [{ a: 0, b: 1, n: 1 }, { a: 0, b: 1, n: 1 }]), 'duplicate pair rejected');
  assert(!B.validPartial(line, [{ a: 0, b: 2, n: 1 }]), 'pair with an island in between rejected');
  assert(!B.validSolution(line, [{ a: 0, b: 1, n: 1 }]), 'unmet clue is not solved');

  /* Two separate satisfied 4-cycles: every clue is met, but the network
   * is not connected. */
  const split = rawPuzzle(7, [
    [0, 0, 2], [0, 2, 2], [2, 0, 2], [2, 2, 2],
    [4, 4, 2], [4, 6, 2], [6, 4, 2], [6, 6, 2]
  ]);
  const bridges = [
    { a: 0, b: 1, n: 1 }, { a: 0, b: 2, n: 1 }, { a: 1, b: 3, n: 1 }, { a: 2, b: 3, n: 1 },
    { a: 4, b: 5, n: 1 }, { a: 4, b: 6, n: 1 }, { a: 5, b: 7, n: 1 }, { a: 6, b: 7, n: 1 }
  ];
  assert(B.validPartial(split, bridges), 'each disconnected cycle obeys local clue limits');
  assert(!B.validSolution(split, bridges), 'disconnected network is not a solution');
});

test('wrong bridges flag excess or unknown pairs, not an unfinished double', () => {
  const p = makePuzzle(5,
    [[0, 0, 2], [0, 2, 4], [0, 4, 2]],
    [{ a: 0, b: 1, n: 2 }, { a: 1, b: 2, n: 2 }]);
  eq(B.wrongBridges(p, []).length, 0, 'nothing wrong yet');
  eq(B.wrongBridges(p, [{ a: 0, b: 1, n: 1 }]).length, 0, 'single is an unfinished double');
  eq(B.wrongBridges(p, [{ a: 0, b: 1, n: 2 }]).length, 0, 'double matches');
  eq(B.wrongBridges(p, [{ a: 0, b: 1, n: 1 }, { a: 1, b: 2, n: 1 }]).length, 0, 'two singles are partial');
  assert(!B.isSolved(p, [{ a: 0, b: 1, n: 1 }, { a: 1, b: 2, n: 1 }]), 'partial is not solved');
  assert(B.isSolved(p, p.solution), 'full solution is solved');
});

test('state round-trips and bad saved data is rejected', () => {
  const p = puzzles[0];
  const state = B.freshState();
  const first = p.solution[0];
  state.bridges.push({ ...first });
  state.undo.push([]);
  state.undo.push([{ ...first }]);
  state.hints.push('bridge:' + B.bridgeKey(first.a, first.b) + ':' + first.n);
  state.elapsed = 1234;
  const restored = B.deserialize(B.serialize(p, state));
  assert(restored, 'restored');
  eq(restored.puzzle.size, p.size, 'size');
  eq(restored.puzzle.clues.join(','), p.clues.join(','), 'clues');
  eq(pairSet(restored.puzzle.solution), pairSet(p.solution), 'solution');
  eq(pairSet(restored.state.bridges), pairSet([first]), 'bridges');
  eq(restored.state.undo.length, 2, 'undo');
  eq(restored.state.hints.length, 1, 'hints');
  eq(restored.state.elapsed, 1234, 'elapsed');

  eq(B.deserialize(null), null, 'null');
  eq(B.deserialize('{'), null, 'bad json');

  const forged = JSON.parse(B.serialize(p, state));
  forged.puzzle.clues[0] = 99;
  eq(B.deserialize(JSON.stringify(forged)), null, 'bad clue number');

  const badSize = JSON.parse(B.serialize(p, state));
  badSize.puzzle.size = 5;
  eq(B.deserialize(JSON.stringify(badSize)), null, 'unsupported size');

  const badSolution = JSON.parse(B.serialize(p, state));
  badSolution.puzzle.solution = badSolution.puzzle.solution.slice(1);
  eq(B.deserialize(JSON.stringify(badSolution)), null, 'incomplete solution');

  const badBridge = JSON.parse(B.serialize(p, state));
  badBridge.state.bridges = [{ a: 0, b: 99, n: 1 }];
  eq(B.deserialize(JSON.stringify(badBridge)), null, 'unknown bridge pair');

  const duplicate = JSON.parse(B.serialize(p, state));
  duplicate.state.bridges = [{ ...first }, { ...first }];
  eq(B.deserialize(JSON.stringify(duplicate)), null, 'duplicate bridge pair');

  const badUndo = JSON.parse(B.serialize(p, state));
  badUndo.state.undo = [[{ a: -1, b: 0, n: 1 }]];
  eq(B.deserialize(JSON.stringify(badUndo)), null, 'illegal undo snapshot');

  const badHints = JSON.parse(B.serialize(p, state));
  badHints.state.hints = [42];
  eq(B.deserialize(JSON.stringify(badHints)), null, 'bad hints');

  const badElapsed = JSON.parse(B.serialize(p, state));
  badElapsed.state.elapsed = -1;
  eq(B.deserialize(JSON.stringify(badElapsed)), null, 'negative elapsed');
});

test('best times keep only real difficulty and size keys', () => {
  eq(B.bestKey('hard', 9), 'hard/9', 'key');
  assert(B.isBestKey('easy/7'), 'easy/7 is valid');
  assert(!B.isBestKey('easy/8'), 'easy/8 is not');
  assert(!B.isBestKey('nope/9'), 'nope is not');
  eq(B.formatTime(65000), '1:05', 'format');
  eq(B.formatTime(3661000), '1:01:01', 'hours');
  const best = B.deserializeBest(JSON.stringify({ 'easy/7': 1000 }));
  eq(best['easy/7'], 1000, 'kept');
  eq(Object.keys(B.deserializeBest(JSON.stringify({ 'easy/8': 1 }))).length, 0, 'rejected');
});

console.log(`\n${count - failures}/${count} passed`);
if (failures) process.exit(1);
