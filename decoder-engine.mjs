/**
 * State machine ported from Vergas' NLC 6.0 decoder (vergas_decoder.script).
 * The game has two modes: powered analysis, and unpowered manual transmission.
 * This is an interactive puzzle, not authentication or access control.
 */
export const ATTEMPT_LIMIT = 8;

function secureRandom() {
  if (!globalThis.crypto?.getRandomValues) throw new Error('Secure random source unavailable');
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 0x100000000;
}

function validateSecret(value) {
  const secret = String(value);
  if (!/^\d{4}$/.test(secret) || new Set(secret).size !== 4) {
    throw new TypeError('The decoder code must contain four distinct digits');
  }
  return secret;
}

/** Sequential sampling without replacement mirrors code_creation(). */
export function generateCode(random = secureRandom) {
  const pool = [...'0123456789'];
  let code = '';
  for (let i = 0; i < 4; i++) {
    const sample = random();
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new RangeError('random() must return a number in [0, 1)');
    }
    code += pool.splice(Math.floor(sample * pool.length), 1)[0];
  }
  return code;
}

/** amount includes exact-position matches, as in the original nested loops. */
export function scoreGuess(guess, secret) {
  let amount = 0;
  let places = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      if (guess[i] === secret[j]) {
        amount++;
        if (i === j) places++;
      }
    }
  }
  return { amount, places };
}

export function createDecoder(options = {}) {
  const random = options.random ?? secureRandom;
  let secret;
  let model;

  function initialize(fixedSecret) {
    secret = fixedSecret === undefined ? generateCode(random) : validateSecret(fixedSecret);
    model = {
      power: false,
      input: '',
      history: [],
      selected: -1,
      attempts: 0,
      lamps: { amount: 0, places: 0 },
      alarm: false,
      alarmReason: null,
      success: false,
      closed: false,
      transmitted: null,
      status: 'ready',
    };
  }
  initialize(options.secret);

  function state() {
    return {
      ...model,
      history: model.history.map(entry => ({ ...entry })),
      lamps: { ...model.lamps },
      limit: ATTEMPT_LIMIT,
      remaining: ATTEMPT_LIMIT - model.attempts,
      mode: model.power ? 'analysis' : 'transmit',
      screenActive: model.power,
    };
  }

  function result(type, sound = null, reason = null, submitted = null) {
    return {
      type, sound, reason, submitted,
      alarm: model.alarm,
      success: model.success,
      closed: model.closed,
      state: state(),
    };
  }

  function alarm(reason) {
    model.alarm = true;
    model.alarmReason ??= reason;
    model.status = 'alarm';
    return result('alarm', 'alarm', reason);
  }

  function select(index) {
    if (!Number.isInteger(index) || index < 0 || index >= model.history.length) return result('noop');
    model.selected = index;
    const { amount, places } = model.history[index];
    model.lamps = { amount, places };
    return result('history', 'click');
  }

  function dispatch(action, value) {
    // A new connection replaces the game menu's destruction/recreation lifecycle.
    if (action === 'reset') {
      initialize(value?.secret);
      return result('reset');
    }
    if (model.closed) return result('noop', null, 'closed');

    switch (action) {
      case 'digit': {
        const digit = String(value);
        if (!/^\d$/.test(digit)) throw new TypeError('digit expects one decimal digit');
        if (model.alarm) return alarm('locked');
        // Ignore excess input in either mode; a typo must not lock the device.
        if (model.input.length >= 4) return result('input-limit', 'reject', 'input-limit');
        if (model.power) {
          // Editing a candidate is not a submission. Reject a repeated digit
          // without discarding the player's analysis or locking the device.
          if (model.input.includes(digit)) return result('input-rejected', 'reject', 'duplicate-digit');
        }
        model.input += digit;
        return result('input', 'click');
      }
      case 'clear':
        if (!model.input.length) return result('noop');
        model.input = '';
        return result('input', 'reject');
      case 'backspace':
        if (!model.input.length) return result('noop');
        model.input = model.input.slice(0, -1);
        return result('input', 'reject');
      case 'power':
        // Switching off resets the analysis session, not the door's code:
        // the player must still be able to transmit the solution after reset.
        if (model.power) initialize(secret);
        else model.power = true;
        return result('power', 'power');
      case 'up':
        return select(model.selected - 1);
      case 'down':
        return select(model.selected + 1);
      case 'select':
        return select(value);
      case 'escape':
        model.closed = true;
        model.status = 'closed';
        return result('closed');
      case 'enter': {
        if (!model.power) {
          // on_quit() forwards whatever was typed to the door; only the exact
          // generated code receives the game's success sentinel 1455987401.
          // The browser consumes a boolean event instead of that engine sentinel.
          model.transmitted = model.input;
          model.success = model.input === secret;
          model.closed = true;
          model.status = model.success ? 'opened' : 'denied';
          return result(model.success ? 'success' : 'denied', model.success ? 'accept' : 'reject', null, model.input);
        }
        if (model.alarm) return alarm('locked');
        if (model.input.length !== 4) return alarm('incomplete-code');
        // Manual mode accepts any digits. Recheck after switching to analysis
        // so repeated digits cannot bypass print-time validation from the Lua.
        if (new Set(model.input).size !== 4) return alarm('duplicate-digit');
        if (model.history.some(entry => entry.code === model.input)) return alarm('repeated-guess');
        if (model.attempts === ATTEMPT_LIMIT) return alarm('attempt-limit');
        const entry = { code: model.input, ...scoreGuess(model.input, secret) };
        model.history.push(entry);
        model.attempts++;
        model.selected = model.history.length - 1;
        model.lamps = { amount: entry.amount, places: entry.places };
        model.input = '';
        return result('analysis', 'accept');
      }
      default:
        throw new RangeError(`Unknown decoder action: ${action}`);
    }
  }

  return Object.freeze({ state, dispatch });
}
