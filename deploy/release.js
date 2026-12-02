// npm run release -- <tag>
import { spawnSync } from 'node:child_process';
import { getRouterState, markRouter, setRouterWeights } from './router.js';

const CONTROL_INTERVAL_MS = 1000;
const MAX_STAGE_MS = 90_000;
const MIN_STAGE_REQUESTS = 20;
const MAX_ERROR_RATE = 0.02;
const STAGES = [
  { weight: 10, minDurationMs: 10_000 },
  { weight: 25, minDurationMs: 5_000 },
  { weight: 40, minDurationMs: 5_000 },
  { weight: 100, minDurationMs: 5_000 },
];

const args = process.argv.slice(2);
if (args.length !== 1 || !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(args[0])) {
  console.error('usage: npm run release -- <valid-image-tag>');
  process.exit(2);
}
const tag = args[0];
const image = `linkbox:${tag}`;

let stopRequested = false;
let originalSlot;
let trafficChanged = false;
const onSignal = (signal) => {
  stopRequested = true;
  console.error(`[release] received ${signal}; restoring traffic to the original slot`);
};
process.on('SIGINT', onSignal);
process.on('SIGTERM', onSignal);

function checkStop() {
  if (stopRequested) throw new Error('release interrupted');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function runDocker(args, { env = process.env, quiet = false, timeout = 120_000 } = {}) {
  const result = spawnSync('docker', args, {
    encoding: 'utf8',
    env,
    timeout,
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

function weightsFor(slot, weight) {
  return slot === 'blue'
    ? { blue: weight, green: 100 - weight }
    : { blue: 100 - weight, green: weight };
}

function identifySlots(state) {
  const blue = state.slots.blue.weight;
  const green = state.slots.green.weight;
  if (blue === 100 && green === 0) return { active: 'blue', idle: 'green' };
  if (green === 100 && blue === 0) return { active: 'green', idle: 'blue' };
  throw new Error(`expected one active slot at 100% and one idle slot at 0%; got blue=${blue} green=${green}`);
}

async function waitForHealthy(slot, env) {
  const containerId = runDocker(['compose', 'ps', '-q', slot], { env, quiet: true });
  if (!containerId) throw new Error(`no container found for newly deployed ${slot} slot`);
  const imageInContainer = runDocker(['inspect', '-f', '{{.Config.Image}}', containerId], { quiet: true });
  if (imageInContainer !== image) {
    throw new Error(`${slot} is running ${imageInContainer}, expected ${image}`);
  }

  const deadline = Date.now() + MAX_STAGE_MS;
  while (Date.now() < deadline) {
    checkStop();
    const status = runDocker(
      ['inspect', '-f', '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}', containerId],
      { quiet: true },
    );
    const [containerStatus, health] = status.split('|');
    if (containerStatus !== 'running') {
      throw new Error(`${slot} container stopped before becoming healthy (state: ${containerStatus})`);
    }
    if (health === 'healthy') {
      console.log(`[release] ${slot} running ${image} and Docker reports healthy`);
      return;
    }
    if (health === 'unhealthy' || health === 'none') {
      throw new Error(`${slot} did not provide a healthy Docker HEALTHCHECK (state: ${health})`);
    }
    await sleep(1000);
  }
  throw new Error(`timed out waiting for Docker to report ${slot} healthy`);
}

function slotDelta(current, baseline, name) {
  return {
    requests: current.slots[name].requests - baseline.slots[name].requests,
    errors: current.slots[name].errors - baseline.slots[name].errors,
  };
}

async function monitorStage({ slot, weight, stageBaseline, releaseBaseline, minDurationMs }) {
  const startedAt = Date.now();
  const expected = weightsFor(slot, weight);

  while (true) {
    checkStop();
    await sleep(CONTROL_INTERVAL_MS);
    const state = await getRouterState();
    if (state.slots.blue.weight !== expected.blue || state.slots.green.weight !== expected.green) {
      throw new Error(`router weights changed externally during the ${weight}% stage`);
    }

    const currentCanary = slotDelta(state, stageBaseline, slot);
    const totalCanary = slotDelta(state, releaseBaseline, slot);
    const oldSlot = slot === 'blue' ? 'green' : 'blue';
    const old = slotDelta(state, stageBaseline, oldSlot);
    const stageErrorRate = currentCanary.requests > 0 ? currentCanary.errors / currentCanary.requests : 0;
    const totalErrorRate = totalCanary.requests > 0 ? totalCanary.errors / totalCanary.requests : 0;
    const stageSeconds = ((Date.now() - startedAt) / 1000).toFixed(1);

    console.log(
      `[release] ${weight}% ${slot}: ${stageSeconds}s; canary +${currentCanary.requests} requests / +${currentCanary.errors} errors; `
      + `${oldSlot} +${old.requests} / +${old.errors}; canary error rates stage=${(stageErrorRate * 100).toFixed(1)}% `
      + `overall=${(totalErrorRate * 100).toFixed(1)}%`,
    );

    const stageFailed = currentCanary.requests >= MIN_STAGE_REQUESTS
      && currentCanary.errors > 0 && stageErrorRate > MAX_ERROR_RATE;
    const releaseFailed = totalCanary.requests >= MIN_STAGE_REQUESTS
      && totalCanary.errors > 0 && totalErrorRate > MAX_ERROR_RATE;
    if (stageFailed || releaseFailed) {
      const failures = stageFailed ? currentCanary : totalCanary;
      const rate = stageFailed ? stageErrorRate : totalErrorRate;
      throw new Error(
        `canary threshold exceeded: ${failures.errors}/${failures.requests} errors `
        + `(${(rate * 100).toFixed(1)}%, limit ${(MAX_ERROR_RATE * 100).toFixed(1)}%)`,
      );
    }

    const elapsed = Date.now() - startedAt;
    if (elapsed >= minDurationMs && currentCanary.requests >= MIN_STAGE_REQUESTS) return state;
    if (elapsed >= MAX_STAGE_MS) {
      throw new Error(
        `${weight}% stage did not produce ${MIN_STAGE_REQUESTS} canary-slot requests within ${MAX_STAGE_MS / 1000} seconds`,
      );
    }
  }
}

async function restoreOriginalSlot(reason) {
  if (!trafficChanged || !originalSlot) return true;
  console.error(`[release] returning all traffic to ${originalSlot}: ${reason}`);
  try {
    const weights = weightsFor(originalSlot, 100);
    const state = await setRouterWeights(weights);
    trafficChanged = false;
    await markRouter(`release rollback to=${originalSlot} reason=${reason}`);
    console.log(`[release] confirmed rollback: blue=${state.slots.blue.weight} green=${state.slots.green.weight}`);
    return true;
  } catch (error) {
    console.error(`[release] CRITICAL: could not confirm traffic restoration: ${error.message}`);
    return false;
  }
}

async function main() {
  const env = { ...process.env };
  const current = await getRouterState();
  const { active, idle } = identifySlots(current);
  originalSlot = active;
  console.log(`[release] active=${active}, idle=${idle}, requested image=${image}`);

  const imageId = runDocker(['image', 'inspect', '-f', '{{.Id}}', image], { quiet: true });
  if (!imageId) throw new Error(`image ${image} is not available locally`);

  const tagVariable = idle === 'blue' ? 'BLUE_TAG' : 'GREEN_TAG';
  env[tagVariable] = tag;
  runDocker(['compose', 'up', '-d', '--no-deps', idle], { env });
  await waitForHealthy(idle, env);
  await markRouter(`release begin tag=${tag} old=${active} new=${idle}`);

  const releaseBaseline = await getRouterState();
  for (const stage of STAGES) {
    checkStop();
    const stageBaseline = await getRouterState();
    const weights = weightsFor(idle, stage.weight);
    trafficChanged = true;
    const state = await setRouterWeights(weights);
    await markRouter(`release stage tag=${tag} slot=${idle} weight=${stage.weight}`);
    console.log(`[release] stage ${stage.weight}%: blue=${state.slots.blue.weight} green=${state.slots.green.weight}`);

    await monitorStage({
      slot: idle,
      weight: stage.weight,
      stageBaseline,
      releaseBaseline,
      minDurationMs: stage.minDurationMs,
    });
  }

  trafficChanged = false;
  await markRouter(`release complete tag=${tag} slot=${idle}`);
  console.log(`[release] complete: ${idle} serves 100%; ${active} remains running`);
}

try {
  await main();
} catch (error) {
  console.error(`[release] failed: ${error.message}`);
  const restored = await restoreOriginalSlot(error.message);
  if (!restored) console.error('[release] traffic state is uncertain; inspect GET :8081/state immediately');
  process.exitCode = 1;
} finally {
  process.off('SIGINT', onSignal);
  process.off('SIGTERM', onSignal);
}
