const CONTROL_URL = process.env.CONTROL_URL ?? 'http://127.0.0.1:8081';
const SLOTS = ['blue', 'green'];

async function requestControl(path, { method = 'GET', body, raw = false } = {}) {
  let response;
  try {
    response = await fetch(`${CONTROL_URL}${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': raw ? 'text/plain' : 'application/json' },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
  } catch (error) {
    throw new Error(`router control ${method} ${path} failed: ${error.message}`, { cause: error });
  }

  if (!response.ok) {
    throw new Error(`router control ${method} ${path} returned HTTP ${response.status}`);
  }

  try {
    return await response.json();
  } catch (error) {
    throw new Error(`router control ${method} ${path} returned invalid JSON`, { cause: error });
  }
}

export async function getRouterState() {
  const state = await requestControl('/state');
  if (!state?.slots || !Array.isArray(state.marks)) {
    throw new Error('router state is missing slots or marks');
  }

  let weightTotal = 0;
  for (const name of SLOTS) {
    const slot = state.slots[name];
    if (!slot || !Number.isInteger(slot.weight) || slot.weight < 0 || slot.weight > 100
      || !Number.isSafeInteger(slot.requests) || slot.requests < 0
      || !Number.isSafeInteger(slot.errors) || slot.errors < 0
      || slot.errors > slot.requests) {
      throw new Error(`router state contains invalid metrics for ${name}`);
    }
    weightTotal += slot.weight;
  }
  if (weightTotal !== 100) throw new Error(`router weights total ${weightTotal}, not 100`);
  return state;
}

export async function setRouterWeights(weights) {
  if (!Number.isInteger(weights.blue) || !Number.isInteger(weights.green)
    || weights.blue < 0 || weights.green < 0 || weights.blue + weights.green !== 100) {
    throw new Error('requested router weights must be nonnegative whole numbers that total 100');
  }

  await requestControl('/weights', { method: 'POST', body: weights });
  const state = await getRouterState();
  if (state.slots.blue.weight !== weights.blue || state.slots.green.weight !== weights.green) {
    throw new Error(`router did not apply requested weights blue=${weights.blue} green=${weights.green}`);
  }
  return state;
}

export async function markRouter(text) {
  try {
    await requestControl('/mark', { method: 'POST', body: text, raw: true });
  } catch (error) {
    console.warn(`[deploy] could not write router mark: ${error.message}`);
  }
}
