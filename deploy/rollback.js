// npm run rollback
import { spawnSync } from 'node:child_process';
import { getRouterState, markRouter, setRouterWeights } from './router.js';

function runDocker(args, { env = process.env, quiet = false } = {}) {
  const result = spawnSync('docker', args, {
    encoding: 'utf8',
    env,
    timeout: 60_000,
    killSignal: 'SIGKILL',
    maxBuffer: 1 << 20,
  });
  if (!quiet) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }
  if (result.error) throw new Error(`docker ${args.join(' ')} failed: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`docker ${args.join(' ')} exited with status ${result.status}`);
  }
  return result.stdout.trim();
}

function previousReleaseOldSlot(state) {
  for (const mark of [...state.marks].reverse()) {
    const match = mark.text.match(/^release begin tag=\S+ old=(blue|green) new=(blue|green)$/);
    if (match) return match[1];
  }
  return undefined;
}

function chooseRollbackSlot(state) {
  const { blue, green } = state.slots;
  if (blue.weight === 100 && green.weight === 0) return 'green';
  if (green.weight === 100 && blue.weight === 0) return 'blue';
  if (blue.weight > green.weight) return 'blue';
  if (green.weight > blue.weight) return 'green';
  const oldSlot = previousReleaseOldSlot(state);
  if (oldSlot) return oldSlot;
  throw new Error(`cannot safely identify the rollback slot from tied weights blue=${blue.weight} green=${green.weight}`);
}

function requireHealthyContainer(slot, env) {
  const containerId = runDocker(['compose', 'ps', '-q', slot], { env, quiet: true });
  if (!containerId) throw new Error(`rollback target ${slot} has no running container`);
  const status = runDocker(
    ['inspect', '-f', '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}', containerId],
    { quiet: true },
  );
  const [containerStatus, health] = status.split('|');
  if (containerStatus !== 'running' || health !== 'healthy') {
    throw new Error(`rollback target ${slot} is not healthy (container=${containerStatus}, health=${health})`);
  }
}

async function main() {
  if (process.argv.length !== 2) {
    throw new Error('usage: npm run rollback');
  }
  const state = await getRouterState();
  const target = chooseRollbackSlot(state);
  const env = { ...process.env };
  requireHealthyContainer(target, env);

  console.log(`[rollback] moving traffic to healthy ${target} slot`);
  const weights = target === 'blue' ? { blue: 100, green: 0 } : { blue: 0, green: 100 };
  const confirmed = await setRouterWeights(weights);
  await markRouter(`rollback complete to=${target}`);

  const finalState = await getRouterState();
  if (finalState.slots.blue.weight !== weights.blue || finalState.slots.green.weight !== weights.green) {
    throw new Error('router did not retain the requested rollback weights');
  }
  console.log(
    `[rollback] confirmed by GET /state: blue=${finalState.slots.blue.weight} green=${finalState.slots.green.weight} `
    + `(request counters blue=${confirmed.slots.blue.requests}, green=${confirmed.slots.green.requests})`,
  );
}

main().catch((error) => {
  console.error(`[rollback] failed: ${error.message}`);
  process.exitCode = 1;
});
