# First-touch coach

Every beat can show a ghost finger that demonstrates the gesture the figure wants: a tap, a drag left or right, or a drag up or down.

- It appears after about 1.3 seconds without a touch on the figure, and the first real touch dismisses it for that beat.
- It never draws in the `?audit` layout pass.
- `src/core/hints.ts` holds `[kind, fx, fy]` per game and beat, as fractions of the body frame. Kind `h` starts on the game's own `Slider` or `Track` when it has one.
- A game can override `coachSpec(frame)` when its figure moves, or return `null` for none.
