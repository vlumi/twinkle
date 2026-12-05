# twinkle

A small digital twin of a production line, and the question of whether it can be trusted.

A line is described as data: processes, the buffers between them, the customer pulling from the end. A discrete-event simulation runs on it. A fake shop floor emits the events a real one would, from a line that differs from the model in ways the model does not know. Calibration fits the model to one run; validation checks it against another; the map shows the nominal, simulated and measured numbers side by side, and a what-if shows where the bottleneck moves when a parameter changes.

It is an experiment for learning the domain by building it, not a product. The thing under test is not the line but the twin: how far from a measured run a simulation still means anything.

![The page: the map with nominal, simulated and measured numbers, the twin's validation, a what-if that moves the bottleneck, and saved scenarios ranked with their confidence](docs/screenshots/scenarios.png)

Live at [twinkle.misaki.fi](https://twinkle.misaki.fi). [SCOPE.md](SCOPE.md) says what was planned and in which order, [ARCHITECTURE.md](ARCHITECTURE.md) how it is put together, [AGENTS.md](AGENTS.md) how to work on it.

## Running it

Node as pinned in `.nvmrc`, then:

```sh
npm install
npm run dev   # the page: the map, the twin's validation, what-if and ranked scenarios, all in the browser
npm run ci    # lint, markdown lint, format check, tests, build: the gate for a push
```

The batch work runs from the command line, on Node's own TypeScript support with no build step:

```sh
npm run sim -- lines/sample.json --shifts 5 --seed 1
```

simulates the line, prints a one-screen summary and writes the events and the report under `runs/`. The same seed gives the same run.

```sh
npm run floor -- lines/sample.json --shifts 5
```

records five shifts on the fake floor, one JSONL run per shift with seeds counting up from `--seed`. The floor runs a hidden line that differs from the model: its parameters are off (`--no-noise`), its cycles slow down over the shift (`--no-drift`), and two of its processes share an operator (`--no-shared-operator`). A run says in its first line which effects were on, and a file recorded with one switched off carries that in its name (`runs/sample-floor-no-shared-operator-1.jsonl`), so the two kinds do not overwrite each other.

```sh
npm run calibrate -- lines/sample.json runs/sample-floor-1.jsonl runs/sample-floor-2.jsonl
```

fits the model to the runs given, prints each parameter next to its nominal value and writes the calibrated model under `runs/`.

```sh
npm run validate -- lines/sample.json runs/sample-floor-1.jsonl runs/sample-floor-2.jsonl runs/sample-floor-3.jsonl
```

calibrates on all runs but the last and tries the result against the last, which it has not seen: fifty simulated shifts against the measured one, measure by measure. It says whether the model holds, at which process the error lives if it does not, which parameters the line hinges on, and what to trust the twin for. `--replications` and `--seed` set how many shifts are simulated for the prediction and from which seed. Record the floor with `--no-shared-operator` to see it hold.

Every run and report carries the fingerprint of the model it belongs to. A run of another line, or of the same line with other numbers, is refused by name.

## Deploy

Static files behind nginx over HTTPS (Let's Encrypt / certbot): the page simulates in the browser, so there is nothing to run on the server. The web root is owned by the deploying user, so nothing needs root after the one-time setup:

```sh
sudo install -d -o "$USER" -g "$USER" /var/www/twinkle
```

[`deploy.sh`](deploy.sh) pulls, builds, copies the result to `releases/<sha>` under the web root, and points the `current` symlink at it; the last three releases are kept. The web root is asked on first run and saved to `.deploy.local`.

```sh
./deploy.sh                          # pull, build, publish
./deploy.sh --no-pull                # build the working tree as-is
WEBROOT=/some/other/path ./deploy.sh # override the web root
```

[`nginx.conf.example`](nginx.conf.example) is the server block it is served from.

**The name.** A little twin. The line on the floor is the real one; twinkle is its small, blinking copy.
