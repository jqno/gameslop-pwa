import S from './shikaku.mjs';

const { DIFFICULTIES } = S;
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

function clueCount(puzzle) {
  return puzzle.clues.filter((v) => v > 0).length;
}

function solvedBy(puzzle, key) {
  const result = S.solveLogically(puzzle, [], DIFFICULTIES[key], null);
  return S.isComplete(puzzle, result) && S.validSolution(puzzle, result.rects);
}

function makePuzzle(size, clues, solution) {
  const puzzle = {
    size,
    difficulty: 'hard',
    clues: new Array(size * size).fill(0),
    solution
  };
  for (const [r, c, n] of clues) puzzle.clues[r * size + c] = n;
  assert(S.validSolution(puzzle, solution), 'hand-made puzzle should be valid');
  return puzzle;
}

const rand = S.rng(23);
const puzzles = [];
for (const key of Object.keys(DIFFICULTIES)) {
  for (const size of S.SIZES) {
    for (let k = 0; k < SAMPLES; k++) puzzles.push(S.generate(key, size, rand));
  }
}

console.log(`shikaku — ${SAMPLES} puzzles per difficulty and size\n`);

test('generated solutions partition the grid into legal rectangles', () => {
  for (const p of puzzles) {
    assert(S.validSolution(p, p.solution), `${p.difficulty} ${p.size} solution`);
    eq(p.solution.reduce((sum, r) => sum + r.w * r.h, 0), p.size * p.size, `${p.difficulty} ${p.size} area`);
  }
});

test('every generated puzzle has exactly one solution', () => {
  for (const p of puzzles) {
    const sols = S.countSolutions(p, 2);
    eq(sols.length, 1, `${p.difficulty} ${p.size} solution count`);
    eq(sols[0].length, clueCount(p), `${p.difficulty} ${p.size} rectangle count`);
    assert(S.validSolution(p, sols[0]), `${p.difficulty} ${p.size} counted solution is legal`);
  }
});

test('every generated puzzle is solved by its difficulty from empty', () => {
  for (const p of puzzles) {
    const solved = S.solveLogically(p, [], DIFFICULTIES[p.difficulty], null);
    assert(solved, `${p.difficulty} ${p.size} contradiction`);
    assert(S.isComplete(p, solved), `${p.difficulty} ${p.size} not fully solved`);
    assert(S.validSolution(p, solved.rects), `${p.difficulty} ${p.size} incomplete partition`);
  }
});

test('solver deductions are part of the solution and name a reason', () => {
  for (const p of puzzles) {
    const steps = [];
    const solved = S.solveLogically(p, [], DIFFICULTIES[p.difficulty], steps);
    assert(solved && S.isComplete(p, solved), 'solved');
    for (const step of steps) {
      assert(p.solution.some((r) => S.sameRect(r, step.rect)), `step ${S.rectKey(step.rect)} is not in the solution`);
      assert(typeof step.technique === 'string' && step.technique.length > 0, 'has a reason');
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

test('a clue with only one possible rectangle forces it', () => {
  const p = makePuzzle(3, [[0, 0, 9]], [{ r: 0, c: 0, w: 3, h: 3 }]);
  const steps = [];
  const solved = S.solveLogically(p, [], DIFFICULTIES.easy, steps);
  assert(solved && S.isComplete(p, solved), 'solved');
  eq(S.rectKey(solved.rects[0]), S.rectKey({ r: 0, c: 0, w: 3, h: 3 }), 'rectangle');
  eq(steps.length, 1, 'one deduction');
});

test('medium puzzles need hidden singles and hard puzzles need cell reasoning', () => {
  const medium = puzzles.find((p) => p.difficulty === 'medium');
  const hard = puzzles.find((p) => p.difficulty === 'hard');
  assert(medium && hard, 'sample puzzles of both harder levels');
  assert(!solvedBy(medium, 'easy'), 'medium should not fall to easy rules');
  const msteps = [];
  const mres = S.solveLogically(medium, [], DIFFICULTIES.medium, msteps);
  assert(S.isComplete(medium, mres), 'medium solved');
  assert(msteps.some((s) => /can only be covered/.test(s.technique)), 'medium uses a hidden single');
  assert(!solvedBy(hard, 'medium'), 'hard should not fall to medium rules');
  const hsteps = [];
  const hres = S.solveLogically(hard, [], DIFFICULTIES.hard, hsteps);
  assert(S.isComplete(hard, hres), 'hard solved');
  assert(hsteps.some((s) => /Only the clue|only belong|would make the rest/i.test(s.technique)),
    'hard uses cell reasoning or probing');
});

test('placement rules reject missing numbers, wrong areas, multiple numbers and overlaps', () => {
  const p = makePuzzle(4,
    [[0, 0, 4], [0, 2, 4], [2, 0, 4], [2, 2, 4]],
    [
      { r: 0, c: 0, w: 2, h: 2 }, { r: 0, c: 2, w: 2, h: 2 },
      { r: 2, c: 0, w: 2, h: 2 }, { r: 2, c: 2, w: 2, h: 2 }
    ]);
  eq(S.placementError(p, [], { r: 0, c: 0, w: 2, h: 2 }), null, 'valid rectangle');
  assert(S.placementError(p, [], { r: 1, c: 1, w: 1, h: 1 }), 'no number inside');
  assert(S.placementError(p, [], { r: 0, c: 0, w: 2, h: 1 }), 'wrong area');
  assert(S.placementError(p, [], { r: 0, c: 0, w: 3, h: 2 }), 'two numbers');
  assert(S.placementError(p, [], { r: 0, c: 0, w: 2, h: 3 }), 'two numbers in a column');
  assert(S.placementError(p, [], { r: 3, c: 3, w: 2, h: 1 }), 'outside the board');
  const first = [{ r: 0, c: 0, w: 2, h: 2 }];
  assert(S.placementError(p, first, { r: 0, c: 1, w: 2, h: 2 }), 'overlap');
  eq(S.placementError(p, first, { r: 2, c: 2, w: 2, h: 2 }), null, 'disjoint rectangle in its own area');
  assert(S.validPartial(p, first), 'valid partial');
  assert(!S.validPartial(p, first.concat([{ r: 0, c: 1, w: 2, h: 2 }])), 'overlapping partial is invalid');
  assert(S.isSolved(p, p.solution), 'complete partition is solved');
});

test('rectangle helpers build boxes in any drag direction', () => {
  eq(S.rectKey(S.rectFromCells(4, 0, 5)), S.rectKey({ r: 0, c: 0, w: 2, h: 2 }), 'down-right');
  eq(S.rectKey(S.rectFromCells(4, 15, 10)), S.rectKey({ r: 2, c: 2, w: 2, h: 2 }), 'up-left');
  eq(S.rectKey(S.rectFromCells(4, 3, 7)), S.rectKey({ r: 0, c: 3, w: 1, h: 2 }), 'vertical');
  eq(S.rectCells(4, { r: 1, c: 2, w: 2, h: 1 }).join(','), '6,7', 'cells');
});

test('wrong rectangles are the ones not in the solution', () => {
  const p = puzzles[0];
  eq(S.wrongRects(p, []).length, 0, 'nothing drawn');
  const part = [p.solution[0]];
  eq(S.wrongRects(p, part).length, 0, 'solution rectangle');
  /* Find another legal rectangle that is not in the solution. */
  const total = p.size * p.size;
  let other = null;
  for (let r = 0; r < p.size && !other; r++) {
    for (let c = 0; c < p.size && !other; c++) {
      for (let w = 1; w <= p.size - c && !other; w++) {
        for (let h = 1; h <= p.size - r && !other; h++) {
          const rect = { r, c, w, h };
          if (S.placementError(p, [], rect) === null && !p.solution.some((s) => S.sameRect(s, rect))) other = rect;
        }
      }
    }
  }
  if (other) {
    eq(S.wrongRects(p, [other]).length, 1, 'legal but wrong rectangle is flagged');
    assert(!S.isSolved(p, [other]), 'not solved');
  }
  assert(!S.isSolved(p, part), 'partial is not solved');
});

test('state round-trips and bad data is rejected', () => {
  const p = puzzles[0];
  const state = S.freshState(p);
  const r0 = p.solution[0];
  state.rects.push({ ...r0 });
  state.undo.push([]);
  state.undo.push([{ ...r0 }]);
  state.hints.push('rect:' + S.rectKey(r0));
  state.elapsed = 1234;
  const restored = S.deserialize(S.serialize(p, state));
  assert(restored, 'restored');
  eq(restored.puzzle.size, p.size, 'size');
  eq(restored.puzzle.clues.join(','), p.clues.join(','), 'clues');
  eq(restored.state.rects.length, 1, 'rects');
  eq(restored.state.undo.length, 2, 'undo');
  eq(restored.state.elapsed, 1234, 'elapsed');

  eq(S.deserialize(null), null, 'null');
  eq(S.deserialize('{'), null, 'bad json');

  const forged = JSON.parse(S.serialize(p, state));
  forged.puzzle.clues[0] = 99;
  eq(S.deserialize(JSON.stringify(forged)), null, 'bad clue number');

  const badSolution = JSON.parse(S.serialize(p, state));
  badSolution.puzzle.solution = badSolution.puzzle.solution.slice(1);
  eq(S.deserialize(JSON.stringify(badSolution)), null, 'incomplete solution');

  const wholeBoard = { r: 0, c: 0, w: p.size, h: p.size };
  assert(S.placementError(p, [], wholeBoard) !== null, 'whole board is not one legal rectangle');

  const badRect = JSON.parse(S.serialize(p, state));
  badRect.state.rects = [wholeBoard];
  eq(S.deserialize(JSON.stringify(badRect)), null, 'illegal drawn rectangle');

  const overlap = JSON.parse(S.serialize(p, state));
  const r1 = p.solution[1];
  overlap.state.rects = [{ ...r0 }, { ...r1 }, { ...r0 }];
  eq(S.deserialize(JSON.stringify(overlap)), null, 'overlapping rectangles');

  const badUndo = JSON.parse(S.serialize(p, state));
  badUndo.state.undo = [[wholeBoard]];
  eq(S.deserialize(JSON.stringify(badUndo)), null, 'illegal undo snapshot');

  const badHints = JSON.parse(S.serialize(p, state));
  badHints.state.hints = [42];
  eq(S.deserialize(JSON.stringify(badHints)), null, 'bad hints');

  const badElapsed = JSON.parse(S.serialize(p, state));
  badElapsed.state.elapsed = -1;
  eq(S.deserialize(JSON.stringify(badElapsed)), null, 'negative elapsed');
});

test('generated random partitions cover the grid without overlap', () => {
  const r = S.rng(99);
  for (const size of S.SIZES) {
    for (let k = 0; k < 10; k++) {
      const rects = S.randomPartition(size, Math.round(size * size / 4), r);
      const seen = new Set();
      for (const rect of rects) {
        assert(S.rectInBounds(size, rect), 'in bounds');
        for (const cell of S.rectCells(size, rect)) {
          assert(!seen.has(cell), 'cell covered twice');
          seen.add(cell);
        }
      }
      eq(seen.size, size * size, 'whole grid covered');
    }
  }
});

test('best times keep only real difficulty and size keys', () => {
  eq(S.bestKey('hard', 8), 'hard/8', 'key');
  assert(S.isBestKey('easy/6'), 'easy/6 is valid');
  assert(!S.isBestKey('easy/5'), 'easy/5 is not');
  assert(!S.isBestKey('nope/6'), 'nope is not');
  eq(S.formatTime(65000), '1:05', 'format');
  eq(S.formatTime(3661000), '1:01:01', 'hours');
  const best = S.deserializeBest(JSON.stringify({ 'easy/6': 1000 }));
  eq(best['easy/6'], 1000, 'kept');
  eq(Object.keys(S.deserializeBest(JSON.stringify({ 'easy/5': 1 }))).length, 0, 'rejected');
});

console.log(`\n${count - failures}/${count} passed`);
if (failures) process.exit(1);
