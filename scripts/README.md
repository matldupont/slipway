# Slipway's own tests

Internal: none of `scripts/` reaches a project.

## Timing tests

A timing test asserts how a reader's cost grows with its input, never how long it takes. A limit in milliseconds
goes red on a busy machine while the code is unchanged, and a red that passes on a re-run teaches people to re-run.

Use `scripts/lib/growth.mjs`: `assertLinear` for a function, `childMs` with `assertGrowth` for a script run as a
child. Choose n so that the pattern you are guarding against takes far longer than the reader (and, in a child,
than Node's startup), then restore that pattern by hand and see the test go red.
