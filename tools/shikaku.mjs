/* Loads the game logic straight out of index.html, so the app stays a
 * single self-contained file with no build step. */
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../shikaku/index.html', import.meta.url), 'utf8');
const match = html.match(/<script id="app">([\s\S]*?)<\/script>/);
if (!match) throw new Error('could not find <script id="app"> in index.html');

const EXPORTS = [
  'SIZES', 'DIFFICULTIES', 'rng', 'shuffle', 'clueList', 'candidatesFor',
  'rectFromCells', 'rectCells', 'rectInBounds', 'rectsOverlap',
  'placementError', 'validPartial', 'validSolution', 'wrongRects', 'isSolved',
  'solveLogically', 'isComplete', 'countSolutions', 'randomPartition',
  'generate', 'serialize', 'deserialize', 'freshState', 'bestKey', 'isBestKey',
  'formatTime', 'deserializeBest', 'sameRect', 'rectKey'
];

const factory = new Function(`${match[1]}\nreturn { ${EXPORTS.join(', ')} };`);
export default factory();
