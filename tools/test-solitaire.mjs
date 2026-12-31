import G from './solitaire.mjs';

const SEEDS = Number(process.env.SEEDS || 100);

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

/* A card from its usual name, such as 'TD' for the ten of diamonds. */
function card(name) {
  return 'A23456789TJQK'.indexOf(name[0]) * 4 + 'CDHS'.indexOf(name[1]);
}

function name(c) {
  return 'A23456789TJQK'[G.rankOf(c) - 1] + 'CDHS'[G.suitOf(c)];
}

function pile(text) {
  if (Array.isArray(text)) return text.map(card);
  return text.split(' ').filter(Boolean).map(card);
}

/* A state from tableau columns as face-up strings or { down, up } objects,
 * then the stock, waste and foundations by suit. It need not hold the whole
 * deck. */
function state(tableau = [], stock = [], waste = [], home = [0, 0, 0, 0]) {
  const cols = [];
  for (let c = 0; c < G.TABLEAU; c++) {
    const col = tableau[c];
    if (col === undefined || col === null) {
      cols.push({ down: [], up: [] });
    } else if (typeof col === 'string' || Array.isArray(col)) {
      cols.push({ down: [], up: pile(col) });
    } else {
      cols.push({ down: pile(col.down || ''), up: pile(col.up || '') });
    }
  }
  return { tableau: cols, stock: pile(stock), waste: pile(waste), home: home.slice() };
}

const seeds = Array.from({ length: SEEDS }, (_, i) => ((i * 7919) % G.DEALS) + 1);

test('deals are repeatable, hold the whole deck, and have the right layout', () => {
  seeds.forEach((seed) => {
    const dealt = G.deal(seed);
    assert(G.isState(dealt), `deal ${seed}`);
    eq(JSON.stringify(G.deal(seed)), JSON.stringify(dealt), `deal ${seed} repeats`);
    eq(dealt.tableau.map((col) => col.down.length).join(), '0,1,2,3,4,5,6', 'face-down counts');
    eq(dealt.tableau.map((col) => col.up.length).join(), '1,1,1,1,1,1,1', 'face-up counts');
    eq(dealt.stock.length, 24, 'stock size');
    eq(dealt.waste.length, 0, 'empty waste');
    eq(dealt.home.join(), '0,0,0,0', 'empty foundations');
  });
  assert(JSON.stringify(G.deal(1)) !== JSON.stringify(G.deal(2)), 'different seeds differ');
});

test('random seeds stay in range', () => {
  const rand = G.rng(5);
  for (let i = 0; i < 2000; i++) {
    const seed = G.randomSeed(rand);
    assert(seed >= 1 && seed <= G.DEALS, `seed ${seed}`);
  }
  eq(G.randomSeed(() => 0), 1, 'lowest');
  eq(G.randomSeed(() => 0.99999999), G.DEALS, 'highest');
});

test('cards stack going down in alternating colours', () => {
  assert(G.fits(card('9H'), card('TS')), 'red on black');
  assert(G.fits(card('9C'), card('TD')), 'black on red');
  assert(!G.fits(card('9D'), card('TH')), 'red on red');
  assert(!G.fits(card('8S'), card('TH')), 'skipping a rank');
  assert(!G.fits(card('JS'), card('TH')), 'going up');
  assert(G.isRun([card('TS'), card('9H'), card('8C')]), 'a run');
  assert(!G.isRun([card('TS'), card('9H'), card('7C')]), 'a broken run');
});

test('only a king goes on an empty column, and runs move together', () => {
  const s = state(['KH QS', 'KD', null, null, 'QC JH', null, null]);
  assert(G.canMove(s, 0, 1, 1), 'queen onto king');
  assert(!G.canMove(s, 0, 2, 1), 'queen to empty');
  assert(G.canMove(s, 0, 2, 2), 'king run to empty');
  assert(!G.canMove(s, 4, 2, 1), 'jack to empty');
  assert(!G.canMove(s, 4, 2, 2), 'queen run to empty');
  const next = G.move(s, 0, 2, 2);
  eq(next.tableau[2].up.map(name).join(' '), 'KH QS', 'whole run moved');
  eq(next.tableau[0].up.length, 0, 'source emptied');
  eq(s.tableau[0].up.length, 2, 'move leaves the old state alone');
});

test('a run moves together onto a fitting card, singly or in part', () => {
  const s = state(['9S 8H 7S', 'TH', '9C', null, null, null, null]);
  assert(G.canMove(s, 0, 1, 3), 'full run onto ten');
  assert(G.canMove(s, 0, 2, 2), 'partial run onto nine');
  assert(!G.canMove(s, 0, 1, 2), 'partial run does not fit');
  assert(!G.canMove(s, 0, 2, 3), 'full run does not fit');
  const next = G.move(s, 0, 1, 3);
  eq(next.tableau[1].up.map(name).join(' '), 'TH 9S 8H 7S', 'moved in order');
  eq(next.tableau[0].up.length, 0, 'source emptied');
  const part = G.move(s, 0, 2, 2);
  eq(part.tableau[2].up.map(name).join(' '), '9C 8H 7S', 'partial moved in order');
  eq(part.tableau[0].up.map(name).join(' '), '9S', 'rest stayed behind');
});

test('taking the last face-up card off a column turns the next card over', () => {
  const s = state([{ down: 'KC', up: '9S' }, 'TH', null, null, null, null, null]);
  const next = G.move(s, 0, 1, 1);
  eq(next.tableau[0].down.length, 0, 'face-down pile emptied');
  eq(next.tableau[0].up.map(name).join(' '), 'KC', 'turned face up');
  eq(next.tableau[1].up.map(name).join(' '), 'TH 9S', 'card moved');
  const s2 = state([{ down: 'KC', up: '9S 8H' }, 'TH', '9C', null, null, null, null]);
  const partial = G.move(s2, 0, 2, 1);
  eq(partial.tableau[0].down.length, 1, 'nothing turned while cards remain');
  eq(partial.tableau[0].up.map(name).join(' '), '9S', 'one card stayed');
  const run = G.move(s2, 0, 1, 2);
  eq(run.tableau[0].down.length, 0, 'turned after moving the run');
  eq(run.tableau[0].up.map(name).join(' '), 'KC', 'next card face up');
});

test('only the top waste card moves, and only to a fitting place or home', () => {
  const s = state(['TH', null, null, null, null, null, null], '', ['AC', '9S'], [0, 0, 0, 0]);
  assert(G.cardsOf(s, G.WASTE).length === 1, 'only top waste card available');
  assert(!G.canMove(s, G.WASTE, 0, 2), 'only one waste card at a time');
  assert(G.canMove(s, G.WASTE, 0, 1), 'nine onto ten');
  const next = G.move(s, G.WASTE, 0, 1);
  eq(next.waste.map(name).join(' '), 'AC', 'top waste card removed');
  eq(next.tableau[0].up.map(name).join(' '), 'TH 9S', 'onto tableau');
  const ace = state([], '', ['AH'], [0, 0, 0, 0]);
  assert(G.canMove(ace, G.WASTE, G.HOME + 2, 1), 'heart ace home');
  assert(!G.canMove(ace, G.WASTE, G.HOME + 1, 1), 'wrong suit');
});

test('foundations build up by suit, one card at a time, and never give cards back', () => {
  const s = state(['KS AH', '2H', '3H', null, null, null, null]);
  assert(G.canMove(s, 0, G.HOME + 2, 1), 'ace');
  assert(!G.canMove(s, 1, G.HOME + 2, 1), 'two before ace');
  assert(!G.canMove(s, 2, G.HOME + 2, 1), 'three before ace');
  const next = G.move(s, 0, G.HOME + 2, 1);
  eq(next.home[2], 1, 'ace home');
  assert(G.canMove(next, 1, G.HOME + 2, 1), 'then the two');
  assert(!G.canMove(next, G.HOME + 2, 0, 1), 'never back from home');
  const wrong = state(['AS', null, null, null, null, null, null]);
  assert(!G.canMove(wrong, 0, G.HOME + 2, 1), 'spade to hearts');
  const pair = state(['AH 2H', null, null, null, null, null, null]);
  assert(!G.canMove(pair, 0, G.HOME + 2, 2), 'only one card goes home');
});

test('drawing moves the stock top to the waste and recycling flips the waste back', () => {
  const s = state([], ['AS', '2S', '3S'], [], [0, 0, 0, 0]);
  const once = G.draw(s);
  eq(once.waste.map(name).join(' '), '3S', 'top drawn');
  eq(once.stock.map(name).join(' '), 'AS 2S', 'rest of stock');
  eq(s.stock.length, 3, 'original left alone');
  const twice = G.draw(once);
  eq(twice.waste.map(name).join(' '), '3S 2S', 'next drawn on top');
  let drained = s;
  for (let i = 0; i < 3; i++) drained = G.draw(drained);
  eq(drained.stock.length, 0, 'stock empty');
  eq(drained.waste.map(name).join(' '), '3S 2S AS', 'all in waste');
  assert(G.canDraw(drained), 'can recycle from waste');
  const recycled = G.draw(drained);
  eq(recycled.waste.length, 0, 'waste empty after recycle');
  eq(recycled.stock.map(name).join(' '), 'AS 2S 3S', 'stock restored');
  eq(name(G.draw(recycled).waste[0]), '3S', 'same card drawn next');
  const empty = state([]);
  assert(!G.canDraw(empty), 'cannot draw from nothing');
  eq(G.draw(empty), empty, 'drawing nothing changes nothing');
});

test('a tap sends a card home, onto a card, to an empty column only for a king, then nowhere', () => {
  eq(G.bestMove(state(['KS AH', 'TC', null, null, null, null, null]), 0, 1), G.HOME + 2, 'home first');
  eq(G.bestMove(state(['KS 9H', 'TC', null, null, null, null, null]), 0, 1), 1, 'onto a card');
  eq(G.bestMove(state(['9H KS', 'JC', null, null, null, null, null]), 0, 1), 2, 'an empty column');
  eq(G.bestMove(state([null, null, null, null, null, null, '9H']), 6, 1), -1, 'only kings take an empty column');
  eq(G.bestMove(state(['AS', null, null, null, null, null, null], '', ['AH'], [0, 0, 0, 0]), G.WASTE, 1), G.HOME + 2, 'waste card home first');
  eq(G.bestMove(state(['2C', null, null, null, null, null, null], '', ['AH'], [0, 0, 0, 0]), G.WASTE, 1), G.HOME + 2, 'home beats the tableau');
  eq(G.bestMove(state(['9C', null, null, null, null, null, null], '', ['8H'], [0, 0, 0, 0]), G.WASTE, 1), 0, 'waste card onto the tableau');
  eq(G.bestMove(state(['9S 8H 7S', 'TH', null, null, null, null, null]), 0, 3), 1, 'whole run');
  eq(G.bestMove(state(['9S 8H 7S', 'TH', null, null, null, null, null]), 0, 1), -1, 'nowhere for the seven');
});

test('cards go home on their own only when nothing needs them', () => {
  assert(G.isSafe(state([]), card('2H')), 'twos');
  const s = state([{ up: 'KS 3H' }], [], [], [1, 0, 2, 1]);
  assert(!G.isSafe(s, card('3H')), 'the black twos might need it');
  eq(G.homeMove(s, true), null, 'so it stays');
  eq(G.homeMove(s, false).from, 0, 'unless asked');
  const t = state([{ up: 'KS 3H' }], [], [], [2, 0, 2, 2]);
  eq(G.homeMove(t, true).to, G.HOME + 2, 'safe once they are home');
  const waste = state([], '', ['2H'], [1, 0, 1, 1]);
  eq(G.homeMove(waste, true).from, G.WASTE, 'safe card on the waste goes home too');
});

test('a game finishes once every card can go home', () => {
  const sorted = state([{ up: 'KS QS JS TS 9S 8S 7S 6S 5S 4S 3S 2S AS' }], [], [], [13, 13, 13, 0]);
  assert(G.canFinish(sorted), 'sorted');
  assert(!G.canFinish(state([{ up: 'AS KS QS JS TS 9S 8S 7S 6S 5S 4S 3S 2S' }], [], [], [13, 13, 13, 0])), 'ace buried');
  assert(G.isWon(state([], [], [], [13, 13, 13, 13])), 'won');
  assert(!G.isWon(state([], [], [], [13, 13, 13, 12])), 'not yet');
});

test('legal moves list only moves that follow the rules', () => {
  const s = state(['9S 8H', 'TH', null, null, null, null, null], '', ['AS'], [0, 0, 0, 0]);
  const moves = G.legalMoves(s);
  assert(moves.some((m) => m.from === 0 && m.to === 1 && m.count === 2), 'run onto the ten');
  assert(moves.some((m) => m.from === G.WASTE && m.to === G.HOME + 3 && m.count === 1), 'ace home');
  assert(!moves.some((m) => m.to === G.WASTE), 'nothing goes to the waste');
  assert(!moves.some((m) => m.from >= G.HOME), 'nothing leaves home');
  assert(moves.every((m) => G.canMove(s, m.from, m.to, m.count)), 'all moves legal');
});

test('random play keeps every card in the game', () => {
  seeds.forEach((seed) => {
    const rand = G.rng(seed);
    let s = G.deal(seed);
    for (let step = 0; step < 200; step++) {
      const options = G.legalMoves(s).map((m) => ({ move: m }));
      if (G.canDraw(s)) options.push({ draw: true });
      if (options.length === 0) break;
      const pick = options[Math.floor(rand() * options.length)];
      if (pick.draw) {
        s = G.draw(s);
      } else {
        s = G.move(s, pick.move.from, pick.move.to, pick.move.count);
      }
      assert(G.isState(s), `seed ${seed} step ${step}`);
    }
  });
});

test('serialize round-trips, and junk is rejected', () => {
  const game = { seed: 7, state: G.deal(7), history: [G.deal(6)] };
  const back = G.deserialize(G.serialize({ game }));
  eq(JSON.stringify(back.game), JSON.stringify(game), 'game');
  eq(G.deserialize(G.serialize({ game: null })).game, null, 'no game under way');
  const save = (changes, stats = {}) => JSON.stringify({ version: 1, ...stats, game: { ...game, ...changes } });
  eq(G.deserialize(null), null, 'null');
  eq(G.deserialize('not json'), null, 'garbage');
  eq(G.deserialize(save({}, { version: 2 })), null, 'another version');
  eq(G.deserialize(save({ seed: 0 })), null, 'no such deal');
  eq(G.deserialize(save({ seed: G.DEALS + 1 })), null, 'out of range');
  eq(G.deserialize(save({ seed: 1.5 })), null, 'fractional seed');
  const missing = G.deal(7);
  missing.stock.pop();
  eq(G.deserialize(save({ state: missing })), null, 'a card missing');
  const twice = G.deal(7);
  twice.waste.push(twice.stock[0]);
  eq(G.deserialize(save({ state: twice })), null, 'a card twice');
  const badHistory = G.deal(7);
  badHistory.tableau[0].down.push(badHistory.tableau[0].up.pop());
  eq(G.deserialize(save({ history: [badHistory] })), null, 'bad history state');
  const noUp = G.deal(7);
  noUp.tableau[1].down.push(noUp.tableau[1].up.pop());
  eq(G.deserialize(save({ state: noUp })), null, 'face-down cards without a face-up card');
});

console.log(`\n${count - failures}/${count} passed`);
process.exit(failures ? 1 : 0);
