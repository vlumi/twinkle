# twinkle — architecture

How the code is laid out and why. [SCOPE.md](SCOPE.md) says what is built; this says where it lives and which decisions hold it together.

## The loop

A run is the one thing everything meets at. The simulator writes runs and the floor writes runs, in the same format; `measure` turns either into a report with the same code. Calibration reads runs and returns a model; validation calibrates on some runs, simulates the result and compares its reports with the report of a run it has not seen.

```text
line model ──► simulate ──► run ──► measure ──► report ──► map
     ▲                       ▲                     │
     │                       │                     ▼
 calibrate ◄── runs ◄── floor (hidden line)     validate ──► confidence in a scenario
```

## Layout

| Path | What it is |
| --- | --- |
| `src/core/model` | The line as data: types, the validator for untrusted JSON, distributions, the schedule's batch sequence, the nominal numbers that need no simulation, the fingerprint that identifies a model, and the ids of the places that are not processes. |
| `src/core/sim` | The discrete-event engine (seeded random numbers, the clock) and the line on top of it; replications. |
| `src/core/run` | The event log, its JSONL form with what is checked on read, and the report measured from it. |
| `src/core/floor` | The floor's effects, the hidden line and the shifts recorded from it. |
| `src/core/calibrate` | Observations pooled from runs, and the model refitted to them. |
| `src/core/validate` | Comparison of a measured run with replications, the validation built on it, and sensitivity analysis. |
| `src/core/scenario` | Changes to a line as data, scenarios tried and ranked against a baseline, and confidence in a scenario. |
| `src/core/map` | The numbers a map shows, in one shape for all three sources. |
| `src/core/stats`, `src/core/text` | Small helpers: moments and quantiles; durations, percentages, pieces and tables as text. The summaries the commands print live with their concepts in the core, so the page can share their formatting. |
| `src/core/input-error.ts` | The error for input the core refuses, as distinct from a fault. |
| `src/cli` | The four commands. The only code that touches the file system. |
| `src/page` | The React page: `map` (the SVG), `twin` (state, toolbar, validation status), `whatif`, `scenarios`. |
| `lines/` | Line models. `runs/` holds generated output and is not committed. |

## Boundaries

- **The core depends on nothing.** It has its own TypeScript project with neither DOM nor Node types. The linter lets it import its own files and nothing else (tests may import the test runner), and denies it `Math.random` and `Date.now`: randomness comes from a seed and time from the simulation's clock. The same files run under Node from the command line, on Node's own type stripping with no build step, and in the browser through Vite.
- **The page computes no number of the line.** `core/map` prepares every figure; the map components place and format them. A test doctors a set of numbers and checks that the doctored values are what is drawn. The page hands runs to the core and never looks inside one.
- **The floor is behind the run format.** Nothing outside `core/floor` sees the hidden line, and the linter stops the page from importing it. A second feed, an import of a real event log, would produce the same `Run` and nothing downstream would change; the interface is extracted when that second implementation exists.
- **The page and the commands do not know each other.** Both are callers of the core; the linter rejects an import from one into the other.
- **Nothing read from a file is trusted.** A line is validated field by field and may hold no field the format does not know. A run is checked event by event: complete for its kind, in time order, within its duration. Both carry a format version. What the core refuses is thrown as an `InputError`, which the commands turn into a message and the page into an alert.

## Decisions

- **Model semantics.** One line, one product family with variants. Each process owns the buffer in front of it. The schedule sets the order in which variants enter, in batches, and releases work to the pacemaker at takt; every other process runs when it has material and room. A finished piece stays in its process until there is room downstream. Breakdowns come on the clock and pause the work under way.
- **Machines in parallel.** A process may have several identical machines drawing on its one buffer, each with its own setup and its own breakdowns; a free machine changes over only while more pieces of the next variant wait than machines are already changing over to it. A run names the machine of an event only where the process has more than one, so the runs of a line without parallel machines are unchanged. Measurement gives a process the time of all its machines, so its load is a share of its whole capacity, and calibration pools what the machines show, taking them to be alike.
- **Named random streams.** Each process draws its cycles, changeovers and failures from streams derived from the seed and a name. A what-if that changes one process leaves the draws of every other untouched, so two runs differ by the change and not by luck. Sensitivity analysis and scenario ranking rely on this.
- **One way of measuring.** Simulated and recorded runs go through the same `measure`. A difference between two reports is then a difference between the lines, not between two ways of counting. The wait in a buffer is the time all pieces spent there over the pieces that left, so that pieces still waiting when the run ends are counted.
- **Identity.** A model is identified by a fingerprint of its content, not by its name: the nominal line, its calibration and last month's version share a name. Every run, report, validation and ranking carries the fingerprint of the model it belongs to, and a run of another model is refused. A floor run also records which of the floor's effects were on.
- **The floor's luck is its own.** The floor derives its random numbers from a domain no simulation seed reaches, so the replications of a validation cannot contain the breakdowns of the shift they are tried against.
- **What the floor hides.** Noise in every parameter and drift over the shift can be absorbed by calibration. A shared operator cannot: the model has no field for it. The simulator takes it as a disturbance that only the floor passes, which is what makes it the thing validation has to find.
- **Validation tolerances.** The measured run is treated as one more draw from what the replications are draws of. A measure agrees when it lies within a Student's t prediction interval around their mean, at a level that shares a 5 % chance of a false alarm among all the comparisons of a validation (Bonferroni), with the spread taken separately above and below the mean because a shift with one long breakdown leans to one side; or within 2 %; or below the resolution of the measure (a takt of waiting, a piece of stock, two points of load). The interval does not widen as replications are added. A comparison whose tolerance exceeds a quarter of the prediction is marked as not sharp: its agreement is reported as "cannot tell", not as trust.
- **The error score** is the root mean square, over all comparisons, of the distance from the prediction as a share of the tolerance: well under one for a model that fits, above one for one that does not.
- **Ranking over predicting.** Scenarios are compared with the baseline replication by replication under the same seeds, and a difference a paired t-test cannot tell from chance at 5 % is reported as no clear difference.
- **Confidence.** Supported, stretched (a parameter moved more than a quarter from its validated value, or the model wrong somewhere else on the line), unsupported (ranked on a measure, or changing a place, that the model got wrong) or unvalidated. A fault at one process shows at its neighbors, so no scenario is supported while the validation fails anywhere.

## Why the sample line looks like this

`lines/sample.json` was tuned as the twin grew, and each property is there for a reason:

- **Demand of 480 a shift against a takt of 56.25 s.** At 450 the line had so much room that no parameter moved any measure. At 480 painting runs at 93 % nominally and the floor's painting slightly over what it can do, so the model and the floor disagree about something that matters.
- **Painting as a clear bottleneck, welding as a clear second.** Assembly was shortened twice, from 50 s to 44 s: first because it sat within two points of painting, then because it tied with welding, which left no bottleneck for a what-if to move to.
- **A stamping press of 20 s.** The floor puts stamping and packing under one operator; at 25 s the pair would have been overloaded rather than busy.

## Known limits

- **Calibration uncertainty is not propagated.** The spread in a validation covers chance from shift to shift, not the uncertainty of the fitted parameters, so a model calibrated on few shifts is flagged more often than the 5 % the rule itself allows.
- **Validation tests the fitted point, not a step away from it.** The unseen shift is the same plant at the same settings as the shifts calibrated on. Whether the model extrapolates to a changed line is not tested; the fake floor could record such a shift.
- **Sensitivities are a one-sided step.** Each parameter is raised by a tenth; near capacity the answer depends on the step, its sign and the horizon, and no standard error is given.
- **Line totals are forgiving.** With the pacemaker paced at takt and deliveries matching demand, total stock is nearly conserved, so lead time and throughput can agree while the stock sits in the wrong buffers. The per-process comparisons are what catch it.
- **Every shift starts from the same stock count.** The floor does not carry state from one shift to the next.
- **Operators are a label.** The model records them; only the floor's shared operator gives them an effect. Capacity is added with machines, not with people.
- **Machines of a process are taken to be alike.** One cycle time and one failure behavior for all of them; a new booth that is faster than the old one cannot be said.
- **Tests lean on the sample line's exact numbers.** Changing `lines/sample.json` means touching several test files, and each test file builds its own small line; shared fixtures are due a cleanup pass.
- **The twin loop is written twice.** The page and the `validate` command each decide how many shifts to calibrate on and how many replications to run; a single function in the core would serve both, and a service after them.
- **Three vocabularies for one thing.** Calibration's parameters, sensitivity's levers and the scenario's levers are declared separately and joined by name; sensitivity re-implements four of the scenario's levers.
- **A scenario does not remember its baseline.** It stores absolute values, and means something else when the baseline changes from calibrated to nominal.
- **The ladder is not quite the flow time.** The time a piece sits stopped in a broken-down process is in neither its cycle nor any wait.
- **Release tokens accumulate.** A pacemaker that falls behind catches up without limit once it can.
- **Shrinking a buffer in a what-if removes the stock that no longer fits**, which the ranking then counts as less stock.
- **`calibrate` and `validate` name their output after one of their inputs**, so two calibrations on different sets of runs can overwrite each other.
