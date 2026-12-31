# Run the logic tests (they load the game straight out of index.html)
test:
    node tools/test.mjs
    node tools/test-crowd.mjs
    node tools/test-gems.mjs
    node tools/test-blocks.mjs
    node tools/test-bubbles.mjs
    node tools/test-minesweeper.mjs
    node tools/test-pipes.mjs
    node tools/test-takuzu.mjs
    node tools/test-breakout.mjs
    node tools/test-2048.mjs
    node tools/test-stars.mjs
    node tools/test-invaders.mjs
    node tools/test-flappy.mjs
    node tools/test-nonogram.mjs
    node tools/test-freecell.mjs
    node tools/test-yahtzee.mjs
    node tools/test-tents.mjs
    node tools/test-kuromasu.mjs
    node tools/test-mastermind.mjs
    node tools/test-blackbox.mjs
    node tools/test-solitaire.mjs
    node tools/test-shikaku.mjs
    node tools/test-bridges.mjs
    node tools/test-lightsup.mjs

# Serve the app so the service worker and manifest work
serve port="8000":
    @echo "http://localhost:{{port}}/"
    python3 -m http.server {{port}}

# Redraw the app icons
icons:
    node tools/make-icons.mjs
