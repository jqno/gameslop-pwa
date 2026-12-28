import B from './blackbox.mjs';

const { SIZES, DIFFICULTIES, EMPTY, ATOM, CROSS, PENALTY_PER_ATOM } = B;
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

/* Port ids for a size: top 0..n-1, right n..2n-1, bottom 2n..3n-1, left 3n..4n-1. */
function port(size, side, idx) {
  return ['top', 'right', 'bottom', 'left'].indexOf(side) * size + idx;
}

function puzzle(difficulty, size, atoms) {
  return { difficulty, size, atoms };
}

const rand = B.rng(41);
const puzzles = [];
for (const difficulty of Object.keys(DIFFICULTIES)) {
  for (const size of SIZES) {
    for (let k = 0; k < SAMPLES; k++) puzzles.push(B.makePuzzle(difficulty, size, rand));
  }
}

console.log(`blackbox — ${SAMPLES} boards per difficulty and size\n`);

test('empty box sends every ray straight through to the opposite port', () => {
  for (const size of SIZES) {
    for (let i = 0; i < size; i++) {
      let res = B.traceRay(size, [], port(size, 'top', i));
      eq(res.type, 'detour', 'top is detour');
      eq(res.exit, port(size, 'bottom', i), 'top exits bottom');
      res = B.traceRay(size, [], port(size, 'bottom', i));
      eq(res.exit, port(size, 'top', i), 'bottom exits top');
      res = B.traceRay(size, [], port(size, 'left', i));
      eq(res.exit, port(size, 'right', i), 'left exits right');
      res = B.traceRay(size, [], port(size, 'right', i));
      eq(res.exit, port(size, 'left', i), 'right exits left');
    }
  }
});

test('a ray aimed straight at an atom is a hit', () => {
  const n = 6;
  const atom = 2 * n + 3;
  eq(B.traceRay(n, [atom], port(n, 'top', 3)).type, 'hit', 'from top');
  eq(B.traceRay(n, [atom], port(n, 'bottom', 3)).type, 'hit', 'from bottom');
  eq(B.traceRay(n, [atom], port(n, 'left', 2)).type, 'hit', 'from left');
  eq(B.traceRay(n, [atom], port(n, 'right', 2)).type, 'hit', 'from right');
});

test('an atom alongside the path deflects a ray 90 degrees away', () => {
  const n = 6;
  /* Ray enters left at row 0, moving right; atom at row 1, col 2 is ahead
   * and below, so it turns up and leaves through the top column 1. */
  let res = B.traceRay(n, [1 * n + 2], port(n, 'left', 0));
  eq(res.type, 'detour', 'deflected ray is a detour');
  eq(res.exit, port(n, 'top', 1), 'exits top column 1');

  /* Entering from the opposite end of that path bends the same way. */
  res = B.traceRay(n, [1 * n + 2], port(n, 'top', 1));
  eq(res.type, 'detour', 'reverse is detour');
  eq(res.exit, port(n, 'left', 0), 'reverse exits left row 0');
});

test('an edge atom can reflect a ray immediately', () => {
  const n = 6;
  /* Atom at row 0, col 0, entering from the left at row 1: the ray turns
   * down at once and leaves through the port it entered. */
  const res = B.traceRay(n, [0], port(n, 'left', 1));
  eq(res.type, 'reflection', 'immediate reflection');
});

test('two deflections cancel out into a reflection', () => {
  const n = 6;
  /* Atoms above and below the path ahead of the ray entering left row 2. */
  const atoms = [1 * n + 2, 3 * n + 2];
  const res = B.traceRay(n, atoms, port(n, 'left', 2));
  eq(res.type, 'reflection', 'double deflection reflects');
});

test('a bent ray can still hit an atom', () => {
  const n = 6;
  /* Entering top column 2, the atom at (1, 3) turns the ray left along
   * row 0; the atom at (0, 0) is then straight ahead. */
  const res = B.traceRay(n, [1 * n + 3, 0], port(n, 'top', 2));
  eq(res.type, 'hit', 'hit after bend');
});

test('detours are symmetric: entering at the exit returns to the entry', () => {
  for (const p of puzzles.slice(0, 60)) {
    for (let entry = 0; entry < 4 * p.size; entry++) {
      const res = B.traceRay(p.size, p.atoms, entry);
      if (res.type !== 'detour') continue;
      const back = B.traceRay(p.size, p.atoms, res.exit);
      eq(back.type, 'detour', 'reverse is detour');
      eq(back.exit, entry, 'reverse exits at original port');
    }
  }
});

test('generated boards have the right atoms for every difficulty and size', () => {
  for (const p of puzzles) {
    const need = DIFFICULTIES[p.difficulty].atoms;
    eq(p.atoms.length, need, 'atom count');
    for (let i = 0; i < p.atoms.length; i++) {
      assert(Number.isInteger(p.atoms[i]), 'integer atom');
      assert(p.atoms[i] >= 0 && p.atoms[i] < p.size * p.size, 'atom in range');
      if (i > 0) assert(p.atoms[i] > p.atoms[i - 1], 'sorted and unique');
    }
  }
  const a = B.makePuzzle('normal', 8, B.rng(99));
  const b = B.makePuzzle('normal', 8, B.rng(99));
  eq(a.atoms.join(','), b.atoms.join(','), 'seeded boards match');
  const seen = new Set();
  for (let i = 0; i < 300; i++) seen.add(B.makePuzzle('normal', 8, rand).atoms.join(','));
  assert(seen.size > 1, 'boards vary');
});

test('probe info marks both ends of a detour and scores correctly', () => {
  const n = 6;
  /* Board has atoms at (2,3) and edge (0,0). */
  const p = puzzle('normal', n, [0, 2 * n + 3, 4 * n + 4, 5 * n + 5]);
  const state = B.freshState(p);
  const hitEntry = port(n, 'top', 3);
  const reflectEntry = port(n, 'left', 1);
  const missEntry = port(n, 'top', 0);
  /* Make sure these entries are not ports another probe already used. */
  for (const entry of [hitEntry, reflectEntry, missEntry]) {
    const res = B.traceRay(p.size, p.atoms, entry);
    if (res.type === 'detour' && (res.exit === hitEntry || res.exit === reflectEntry || res.exit === missEntry)) {
      throw new Error('test setup choices share ports');
    }
  }
  state.probes = [hitEntry, reflectEntry, missEntry];
  const info = B.probeInfo(p, state);
  eq(info.ports[hitEntry].type, 'hit', 'hit marked');
  eq(info.ports[reflectEntry].type, 'reflection', 'reflection marked');
  const wrongMark = info.ports[missEntry];
  assert(wrongMark.type === 'hit' || wrongMark.type === 'reflection' || wrongMark.type === 'detour', 'third marked');
  /* Score is the number of points for each probe actually fired. */
  let expected = 0;
  for (const entry of state.probes) {
    expected += B.traceRay(p.size, p.atoms, entry).type === 'detour' ? 2 : 1;
  }
  eq(info.probeScore, expected, 'probe score');
  eq(info.score, expected, 'no penalty yet');
  state.penalty = 15;
  eq(B.probeInfo(p, state).score, expected + 15, 'penalty added');
  /* Check the detour's two ports share the same number. */
  for (let k = 0; k < state.probes.length; k++) {
    const entry = state.probes[k];
    const mark = info.ports[entry];
    if (mark.type === 'detour') {
      const other = info.ports[mark.exit];
      eq(other.number, mark.number, 'same detour number');
      eq(other.exit, entry, 'points back');
    }
  }
});

test('probe numbers count detours only and number them in order', () => {
  const n = 6;
  const p = puzzle('normal', n, [2 * n + 3]);
  const state = B.freshState(p);
  const hit = port(n, 'top', 3);
  const miss = port(n, 'left', 0);
  state.probes = [hit, miss];
  const info = B.probeInfo(p, state);
  eq(info.ports[hit].type, 'hit', 'hit');
  const detour = info.ports[miss];
  eq(detour.type, 'detour', 'detour');
  eq(detour.number, 1, 'first detour is numbered 1');
  eq(info.ports[detour.exit].number, 1, 'exit shares number 1');
});

test('solved requires the exact atoms, or an indistinguishable set', () => {
  const n = 6;
  const atoms = [0, 1, 3, 35];
  const p = puzzle('normal', n, atoms);
  const state = B.freshState(p);
  assert(!B.isSolved(p, state), 'fresh is not solved');

  /* Exact placement. */
  for (const a of atoms) state.marks[a] = ATOM;
  assert(B.isSolved(p, state), 'exact placement solved');

  /* Wrong placement with the right count is not solved. */
  const wrong = B.freshState(p);
  for (const a of [0, 1, 3, 34]) wrong.marks[a] = ATOM;
  assert(!B.isSolved(p, wrong), 'wrong placement not solved');

  /* Too few atoms is never solved. */
  const few = B.freshState(p);
  few.marks[0] = ATOM;
  assert(!B.isSolved(p, few), 'too few not solved');

  /* A known collision on 6x6: these two four-atom boards have the same
   * result on every port, so the second placement must also be accepted. */
  const twin = puzzle('normal', n, [0, 1, 33, 35]);
  eq(B.fullSignature(n, atoms), B.fullSignature(n, [0, 1, 33, 35]), 'twin signatures match');
  const twinState = B.freshState(twin);
  for (const a of atoms) twinState.marks[a] = ATOM;
  assert(B.isSolved(twin, twinState), 'indistinguishable placement solved');
});

test('wrongAtomCount counts placed atoms outside the hidden set', () => {
  const n = 6;
  const p = puzzle('normal', n, [0, 1, 3, 35]);
  const state = B.freshState(p);
  for (const a of [0, 1, 3, 35]) state.marks[a] = ATOM;
  eq(B.wrongAtomCount(p, state), 0, 'exact');
  state.marks[3] = EMPTY;
  state.marks[2] = ATOM;
  eq(B.wrongAtomCount(p, state), 1, 'one swapped out');
  state.marks[1] = EMPTY;
  state.marks[4] = ATOM;
  eq(B.wrongAtomCount(p, state), 2, 'two swapped out');
  const h = B.freshState(p);
  h.hints.push(0);
  h.marks[1] = ATOM;
  h.marks[2] = ATOM;
  h.marks[3] = ATOM;
  h.marks[35] = ATOM;
  /* Hints count as placed, and only the wrong mark at 2 is wrong. */
  eq(B.placedAtoms(h).length, 5, 'hint plus marks');
  eq(B.wrongAtomCount(p, h), 1, 'hint is not wrong');
});

test('state round-trips, including hints, probes, marks and undo', () => {
  const n = 6;
  const p = puzzle('normal', n, [0, 1, 3, 35]);
  const state = B.freshState(p);
  state.marks[2] = ATOM;
  state.marks[20] = CROSS;
  state.probes = [port(n, 'left', 0), port(n, 'top', 5)];
  state.hints.push(35);
  state.penalty = 10;
  state.elapsed = 4321;
  state.undo.push({ k: 'm', i: 2, p: EMPTY });
  state.undo.push({ k: 'p' });
  state.undo.push({ k: 'c', a: 10 });
  state.undo.push({
    k: 'r',
    marks: new Array(n * n).fill(EMPTY),
    probes: [],
    penalty: 0
  });

  const restored = B.deserialize(B.serialize(p, state));
  assert(restored, 'restored');
  eq(restored.puzzle.difficulty, p.difficulty, 'difficulty');
  eq(restored.puzzle.size, p.size, 'size');
  eq(restored.puzzle.atoms.join(','), p.atoms.join(','), 'atoms');
  eq(restored.state.marks.join(','), state.marks.join(','), 'marks');
  eq(restored.state.probes.join(','), state.probes.join(','), 'probes');
  eq(restored.state.hints.join(','), state.hints.join(','), 'hints');
  eq(restored.state.penalty, state.penalty, 'penalty');
  eq(restored.state.elapsed, state.elapsed, 'elapsed');
  eq(restored.state.solved, false, 'not yet checked');
  eq(JSON.stringify(restored.state.undo), JSON.stringify(state.undo), 'undo');

  /* A solved game round-trips, and a save that has not yet recorded its
   * solve still loads (the UI marks it solved as soon as it renders). */
  const solvedState = B.freshState(p);
  for (const a of p.atoms) solvedState.marks[a] = ATOM;
  solvedState.solved = true;
  const solvedRestored = B.deserialize(B.serialize(p, solvedState));
  assert(solvedRestored, 'solved restored');
  eq(solvedRestored.state.solved, true, 'solved flag restored');
  solvedState.solved = false;
  const unchecked = B.deserialize(B.serialize(p, solvedState));
  assert(unchecked, 'unchecked exact placement restored');
  eq(unchecked.state.solved, false, 'unchecked stays unsolved');
});

test('bad saved data is rejected', () => {
  const n = 6;
  const p = puzzle('normal', n, [0, 1, 3, 35]);
  const state = B.freshState(p);
  state.marks[2] = ATOM;
  state.probes = [port(n, 'left', 0), port(n, 'top', 5)];
  state.hints.push(35);
  state.penalty = 10;
  state.elapsed = 50;
  state.undo.push({ k: 'm', i: 2, p: EMPTY });
  const base = B.serialize(p, state);
  const mutate = (fn) => {
    const data = JSON.parse(base);
    fn(data);
    return B.deserialize(JSON.stringify(data));
  };

  eq(B.deserialize(null), null, 'null');
  eq(B.deserialize('{'), null, 'bad json');
  eq(B.deserialize(JSON.stringify({ version: 2, puzzle: p, state })), null, 'wrong version');
  eq(mutate((d) => { d.puzzle.difficulty = 'insane'; }), null, 'unknown difficulty');
  eq(mutate((d) => { d.puzzle.size = 7; }), null, 'size not offered');
  eq(mutate((d) => { d.puzzle.atoms.pop(); }), null, 'too few atoms');
  eq(mutate((d) => { d.puzzle.atoms[1] = d.puzzle.atoms[0]; }), null, 'duplicate atom');
  eq(mutate((d) => { const t = d.puzzle.atoms[0]; d.puzzle.atoms[0] = d.puzzle.atoms[1]; d.puzzle.atoms[1] = t; }), null, 'unsorted atoms');
  eq(mutate((d) => { d.puzzle.atoms[3] = 99; }), null, 'atom out of range');
  eq(mutate((d) => { d.state.marks.pop(); }), null, 'short marks');
  eq(mutate((d) => { d.state.marks[0] = 9; }), null, 'bad mark value');
  eq(mutate((d) => { d.state.probes[1] = d.state.probes[0]; }), null, 'duplicate probe port');
  eq(mutate((d) => { d.state.probes.push(999); }), null, 'probe out of range');
  eq(mutate((d) => { d.state.probes = [port(n, 'right', 1), port(n, 'left', 4)]; }), null, 'probe enters at an earlier exit');
  eq(mutate((d) => { d.state.hints = [2]; }), null, 'hint not an atom');
  eq(mutate((d) => { d.state.hints = [35, 35]; }), null, 'duplicate hint');
  eq(mutate((d) => { d.state.hints = [36]; }), null, 'hint out of range');
  eq(mutate((d) => { d.state.hints = [0]; d.state.marks[0] = CROSS; }), null, 'mark on hinted cell');
  eq(mutate((d) => { d.state.penalty = -5; }), null, 'negative penalty');
  eq(mutate((d) => { d.state.penalty = 3; }), null, 'penalty not a multiple of 5');
  eq(mutate((d) => { d.state.penalty = 2.5; }), null, 'fractional penalty');
  eq(mutate((d) => { d.state.elapsed = -1; }), null, 'negative elapsed');
  eq(mutate((d) => { d.state.elapsed = 1.5; }), null, 'fractional elapsed');
  eq(mutate((d) => { delete d.state.solved; }), null, 'missing solved flag');
  eq(mutate((d) => { d.state.solved = 'yes'; }), null, 'non-boolean solved flag');
  eq(mutate((d) => { d.state.solved = true; }), null, 'solved flag on an unsolved placement');
  eq(mutate((d) => { d.state.undo = {}; }), null, 'undo not a list');
  eq(mutate((d) => { d.state.undo[0].k = 'x'; }), null, 'unknown undo kind');
  eq(mutate((d) => { d.state.undo[0].p = 9; }), null, 'bad undo mark value');
  eq(mutate((d) => { d.state.undo[0].i = 999; }), null, 'bad undo mark index');
  eq(mutate((d) => { d.state.undo.push({ k: 'c', a: 3 }); }), null, 'bad undo penalty amount');
  eq(mutate((d) => { d.state.undo.push({ k: 'r', marks: [], probes: [], penalty: 0 }); }), null, 'bad reset marks');
  eq(mutate((d) => { d.state.undo.push({ k: 'r', marks: new Array(n * n).fill(EMPTY), probes: [], penalty: -5 }); }), null, 'bad reset penalty');
  eq(mutate((d) => { d.state.penalty = 10; d.state.undo.push({ k: 'c', a: 50 }); }), null, 'undo penalty too large');

  const restored = B.deserialize(base);
  assert(restored, 'the unmodified save still loads');
});

test('best scores keep only real difficulty/size keys with non-negative integers', () => {
  eq(B.bestKey('hard', 8), 'hard/8', 'key');
  for (const difficulty of Object.keys(DIFFICULTIES)) {
    for (const size of SIZES) {
      assert(B.isBestKey(B.bestKey(difficulty, size)), `${difficulty}/${size} is valid`);
    }
  }
  assert(!B.isBestKey('insane/8'), 'bad difficulty key');
  assert(!B.isBestKey('normal/7'), 'bad size key');

  const good = B.deserializeBest(JSON.stringify({ 'normal/8': 12, 'hard/10': 0 }));
  eq(good['normal/8'], 12, 'kept');
  eq(good['hard/10'], 0, 'zero score kept');
  eq(Object.keys(B.deserializeBest(JSON.stringify({ 'normal/8': -1 }))).length, 0, 'negative rejected');
  eq(Object.keys(B.deserializeBest(JSON.stringify({ 'normal/8': 1.5 }))).length, 0, 'fraction rejected');
  eq(Object.keys(B.deserializeBest(JSON.stringify({ 'normal/8': '3' }))).length, 0, 'string rejected');
  eq(Object.keys(B.deserializeBest(JSON.stringify({ 'normal/7': 4 }))).length, 0, 'bad key rejected');
  eq(Object.keys(B.deserializeBest('[]')).length, 0, 'list rejected');
  eq(Object.keys(B.deserializeBest('nope')).length, 0, 'garbage rejected');

  eq(B.formatTime(65000), '1:05', 'format');
  eq(B.formatTime(3661000), '1:01:01', 'hours');
});

test('penalty constant is five points', () => {
  eq(PENALTY_PER_ATOM, 5, 'penalty');
});

console.log(`\n${count - failures}/${count} passed`);
if (failures) process.exit(1);
