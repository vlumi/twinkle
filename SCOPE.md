# twinkle — scope

A small digital twin of a production line, built to find out what the words mean when they have to run.

**The name:** a little twin. The line on the floor is the real one; twinkle is its small, blinking copy.

**Status:** experiment, not a product. Bootstrapped 2026-12-01. Milestones get their dates on the headings as they land. A sibling of [tourian](https://github.com/vlumi/tourian), [nebulosa](https://github.com/vlumi/nebulosa) and [fiftysixty](https://github.com/vlumi/fiftysixty): built to understand a domain by building it, on a toolchain copied rather than reinvented.

## The idea

A digital twin, stripped of marketing, is three things wired into a loop. A **model** of the real thing: here a production line as processes, the buffers between them, and the customer pulling from the end. A **feed** from the real thing that keeps the model's numbers true: cycle times, downtime and stock levels measured from the floor rather than typed in from a whiteboard. A **simulation** that runs on the model, so a change can be tried before anyone touches the floor. Without the feed it is a digital model, a spreadsheet with a nicer drawing. With the feed but no simulation it is a dashboard. The twin is the loop: the floor updates the model, the model predicts, the line is changed, the floor confirms or does not.

The question twinkle exists to answer is the one that sets off the alarm: when a parameter is moved away from the run it was measured on, how does anyone know the simulation still matches reality? The answer, as far as there is one, is the discipline of verification and validation, and it is built in rather than bolted on. Calibrate on one run and validate on another. Keep the structure right (a line with buffers is a queueing network, and Little's law and Kingman's formula say how it moves) so that a parameter change moves the model in the right direction even when the absolute number is off. Rank options rather than predict numbers. Trust the model one step away from a measured state and no further, and let every kaizen round test the previous prediction.

## What is built

- **The line as data.** A JSON model: processes with a cycle time distribution, changeover time, availability (time between failures, time to repair), machines in parallel and operators; buffers with capacity and initial stock; the customer's demand per shift, which gives takt time; the information flow from the schedule to the pacemaker process. The material and information flow diagram, as data.
- **The simulator.** Discrete-event, in plain TypeScript with no browser dependency: items move through processes, buffers fill, block and starve, machines break and get repaired, changeovers interrupt. Seeded, so a run is reproducible. Outputs: lead time against value-added time, work in process per buffer over time, utilization per process, throughput, and which process is the bottleneck.
- **The floor.** A fake shop floor that emits timestamped events (item started, item finished, machine down, machine up, changeover) from a hidden true line that differs from the nominal model: noise, drift over the shift, and at least one effect the model does not have, such as an operator shared between two processes or material arriving late. Events are written as JSONL runs. The feed is a seam: the fake floor is its first implementation, an import of someone's real event log the second.
- **Calibration.** From a run's events, estimate each process's cycle time distribution, availability and changeover, and produce a calibrated model next to the nominal one, with the differences shown.
- **Validation.** Calibrate on run A, simulate, compare against run B that the model never saw: lead time, WIP, throughput, with an error score. Sensitivity analysis says which parameters the answer actually hinges on. The report is honest about where the twin is trustworthy and where it is fiction.
- **The view.** A page that draws the map in the usual notation (process boxes with their data boxes, inventory triangles, the customer and the supplier, information flow arrows, the timeline ladder of waiting and value-added time at the bottom) with nominal, simulated and measured numbers on it. What-if: change a parameter, rerun, see the numbers before and after side by side on one map, and the bottleneck move.

## Not built

- Real connectors to a floor (sensors, cameras, an execution system). The feed seam is there; the real implementations are someone else's work.
- Optimization. The twin ranks options a person proposes; it does not search for them.
- Multi-product routing, layouts, people walking. One line, one product family, until the single line is trustworthy.

## Tech

- **Language:** TypeScript throughout. The model, the simulator, the floor and the calibration are a dependency-free library under `src/core/`, run from the command line with Node for the batch work and imported by the page for the interactive work.
- **App:** React + Vite, SVG for the map, no chart library until one is needed.
- **Testing:** Vitest for the library (the simulator against the queueing formulas on simple lines, calibration against known true parameters), React Testing Library for the page.
- **Tooling:** oxlint, prettier, markdownlint; `npm run ci` is the gate and hosted CI runs the same.
- **Runs:** `runs/` holds generated events and simulation output and is never committed; a run is reproducible from its seed.
- **License:** MIT.

## Milestones

### M0 — Bootstrap (done 2026-12-01)

This document, the README, the rules, the toolchain (Vite, React, TypeScript, Vitest, oxlint, prettier, markdownlint) and CI. An empty page that builds.

### M1 — The line as data (done 2026-12-01)

The model schema with its types and a validator, a sample line of five processes with buffers and a customer, and the derived numbers that need no simulation: takt time, nominal value-added time, nominal lead time from the stock on hand by Little's law. Tests on the arithmetic.

### M2 — The simulator (done 2026-12-01)

The discrete-event engine (clock, event queue, seeded random numbers) and the line on top of it: processes pulling from the buffer before and pushing to the one after, blocking when full and starving when empty, breakdowns and repairs, changeovers. A shift of N hours, with the outputs listed above as a JSON report and a one-screen text summary. `npm run sim -- lines/sample.json`. Tests: a single process with exponential arrivals reproduces the M/M/1 numbers; a balanced line has no bottleneck; a slow process in the middle becomes one.

### M3 — The floor (done 2026-12-01)

The hidden true line and the event generator, with the noise, the drift and the unmodelled effect switchable. `npm run floor -- lines/sample.json --shifts 5` writes one JSONL run per shift under `runs/`. Tests: the generated events are consistent (every start has an end, downtime never overlaps processing).

### M4 — Calibration (done 2026-12-01)

Cycle time distributions, availability and changeover estimated from a run, the calibrated model written next to the nominal one, and the difference reported per process. `npm run calibrate -- lines/sample.json runs/<run>`. Tests: calibration on a run generated from known parameters recovers them within tolerance.

### M5 — Validation (done 2026-12-01)

Calibrate on one run, simulate, compare with another run: the error score, the sensitivity analysis, and the report that says where the model holds. `npm run validate -- lines/sample.json runs/<a> runs/<b>`. Tests: a model calibrated with the unmodelled effect off validates; with it on, the report names the process where the error lives.

### M6 — The view (done 2026-12-01)

The map in the standard notation with nominal, simulated and measured numbers, the timeline ladder, and what-if with the numbers before and after side by side on one map. The page loads a line and a run, and can run the simulator in the browser.

### M7 — Scenarios (done 2026-12-01)

Saved what-if scenarios, ranked on the chosen measure, with the bottleneck shift and the confidence from validation shown next to each. The point where the thing is a tool rather than a demo.

## Next

Things that become interesting once M7 holds: a second feed implementation from a real event log; the simulation as a service behind an API for a page that is not this one; the model versioned so that a scenario can be replayed against the line as it was.
