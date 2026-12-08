(() => {
  'use strict';
  const Data = typeof module === 'object' ? require('./data.js') : globalThis.SchoolData;
  const { rules, roster } = Data;
  const neutral = Object.freeze({ x: 0, y: 0, buttons: 0 });
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const away = (a, b) => {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    const len = Math.hypot(dx, dz);
    return len < .0001 ? [1, 0] : [dx / len, dz / len];
  };
  const numbers = mask => [1, 2, 3, 4].filter((_, i) => mask & (1 << i)).join('+');
  const direction = (x, y) => (y === 1 ? 'd' : y === -1 ? 'u' : '') + (x === 1 ? 'f' : x === -1 ? 'b' : '');
  const newStats = () => ({ hits: 0, blocks: 0, maxCombo: 0, damage: 0 });

  function fighter(id, index) {
    return {
      model: roster[id], index, x: index ? 1.25 : -1.25, z: 0, height: 0, vertical: 0,
      hp: rules.health, gauge: 0, wins: 0, state: 'idle', attack: null, stun: 0,
      down: 0, wake: 0, side: 0, dash: 0, dashes: {}, walk: 0,
      air: false, combo: 0, bounced: false, wallUsed: false, stunFrom: -1,
      lastInput: neutral, pending: null, buffer: [], history: [], lastDown: -1,
      held: neutral, stats: newStats(), guard: '', lastDamage: -1000, facing: index ? [-1, 0] : [1, 0]
    };
  }

  class Match {
    constructor({ fighters = ['CH-02','CH-05'], stage = 'ST-01', mode = 'cpu', wins = 3,
      time = 60, difficulty = 1, seed = 7919 } = {}) {
      this.config = { fighters: [...fighters], stage, mode, wins, time, difficulty, seed };
      this.fighters = fighters.map(fighter);
      this.frame = 0;
      this.clock = 0;
      this.phase = mode === 'training' ? 'fight' : 'ready';
      this.phaseTicks = 0;
      this.round = 1;
      this.validRounds = 0;
      this.remaining = time ? time * rules.frames : Infinity;
      this.freeze = 0;
      this.yaw = 0;
      this.throw = null;
      this.winner = null;
      this.roundWinner = null;
      this.events = [];
      this.lastContact = null;
      this.seed = seed >>> 0;
      this.brain = { due: 0, until: 0, relative: 0, y: 0 };
      this.training = { dummy: 'stand', recover: true, autoCharge: false, boxes: false, recording: false, tape: [], playback: false, playhead: 0 };
    }
    random() {
      this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
      return this.seed / 4294967296;
    }
    startRound() {
      this.fighters = this.fighters.map((f, i) => Object.assign(fighter(f.model.id, i), { wins: f.wins, stats: f.stats }));
      this.remaining = this.config.time ? this.config.time * rules.frames : Infinity;
      this.phase = this.config.mode === 'training' ? 'fight' : 'ready';
      this.phaseTicks = 0;
      this.freeze = 0;
      this.yaw = 0;
      this.throw = null;
      this.roundWinner = null;
      this.lastContact = null;
      this.brain = { due: this.clock, until: this.clock, relative: 0, y: 0 };
      this.training.playhead = 0;
      this.events.push({ type: 'ready' });
    }
    resetTraining() {
      if (this.config.mode !== 'training') return;
      this.startRound();
      this.fighters.forEach(f => { f.stats = newStats(); });
    }
    sign(f) {
      const opponent = this.fighters[1 - f.index];
      return (opponent.x - f.x) * Math.cos(this.yaw) + (opponent.z - f.z) * Math.sin(this.yaw) >= 0 ? 1 : -1;
    }
    tickCameraAxis() {
      const [a,b] = this.fighters;
      let offset = Math.atan2(b.z - a.z, b.x - a.x) - this.yaw;
      offset = Math.atan2(Math.sin(2 * offset), Math.cos(2 * offset)) * .5;
      this.yaw += clamp(offset, -.055, .055) * .35;
    }
    cpu() {
      const [target, self] = this.fighters;
      const brain = this.brain;
      const skill = clamp(this.config.difficulty, 0, 2);
      const xSign = this.sign(self);
      if (this.clock < brain.due || self.attack || self.stun || self.down || self.air || this.throw) {
        return this.clock < brain.until ? { x: brain.relative * xSign, y: brain.y, buttons: 0 } : neutral;
      }
      brain.due = this.clock + [24,16,10][skill] + Math.floor(this.random() * [13,9,9][skill]);
      brain.until = brain.due;
      brain.relative = 0;
      brain.y = 0;
      const range = distance(self, target);
      const roll = this.random();
      if (range > 1.62) {
        brain.relative = 1;
        return { x: xSign, y: 0, buttons: 0 };
      }
      if (target.attack && roll < [.38,.61,.78][skill]) {
        brain.relative = -1;
        brain.y = target.attack.move.level === 'L' && skill > 0 ? 1 : target.attack.move.level === 'T' ? -1 : 0;
        return { x: -xSign, y: brain.y, buttons: 0 };
      }
      if (roll < .11) {
        brain.y = -1;
        return { x: 0, y: -1, buttons: 0 };
      }
      if (roll > .94) {
        brain.relative = -1;
        return { x: -xSign, y: 0, buttons: 0 };
      }
      if (self.gauge >= 100 && roll > .57) return { x: 0, y: 0, buttons: 15 };
      const attacks = self.model.look === 'judo' && range < 1.2
        ? [[1,0,5],[0,0,1],[1,1,1],[0,1,8],[0,0,2]]
        : [[0,0,1],[1,0,2],[0,1,4],[-1,0,2],[1,0,8],[1,1,2],[0,0,4]];
      const [relative, y, buttons] = attacks[Math.floor(this.random() * attacks.length)];
      return { x: relative * xSign, y, buttons };
    }
    trainingInput(input) {
      const t = this.training;
      if (t.recording) {
        t.tape.push({ ...input });
        if (t.tape.length >= 600) t.recording = false;
        return input;
      }
      if (t.playback && t.tape.length) {
        const sample = t.tape[t.playhead++];
        if (t.playhead >= t.tape.length + 45) t.playhead = 0;
        return sample || neutral;
      }
      const f = this.fighters[1];
      if (t.dummy === 'cpu') return this.cpu();
      if (t.dummy === 'guard' || t.dummy === 'low') {
        return { x: -this.sign(f), y: t.dummy === 'low' ? 1 : 0, buttons: 0 };
      }
      return t.dummy === 'player' ? input : neutral;
    }
    sample(f, input) {
      const sign = this.sign(f);
      const relative = input.x * sign;
      const last = f.lastInput;
      if (input.x && last.x !== input.x && !input.y) {
        if (this.frame - (f.dashes[relative] ?? -100) <= rules.dashWindow) f.dash = 12 * relative;
        f.dashes[relative] = this.frame;
      }
      if (last.y !== input.y) {
        if (input.y === 1) {
          f.lastDown = this.frame;
          f.crouchTick = this.clock;
        }
        if (input.y === 0 && last.y === 1 && this.frame - f.lastDown < 9) f.side = 15;
      }
      const rise = input.buttons & ~last.buttons;
      if (rise) {
        if (f.pending && this.frame - f.pending.frame <= rules.chordWindow) f.pending.mask |= rise | input.buttons;
        else f.pending = { frame: this.frame, mask: rise | input.buttons, direction: direction(relative, input.y) };
      }
      if (f.pending && (this.frame - f.pending.frame >= rules.chordWindow || f.pending.mask === 15)) {
        const command = numbers(f.pending.mask);
        const d = f.pending.direction;
        f.buffer.push({ mask: f.pending.mask, command, direction: d, expires: this.clock + rules.buffer });
        f.history.unshift((d ? d + '+' : '') + command);
        f.history.length = Math.min(f.history.length, 12);
        f.pending = null;
      }
      if (!rise && (last.x !== input.x || last.y !== input.y) && (relative || input.y)) {
        f.history.unshift(direction(relative, input.y));
        f.history.length = Math.min(f.history.length, 12);
      }
      f.buffer = f.buffer.filter(entry => entry.expires >= this.clock);
      f.lastInput = input;
      f.held = { ...input, relative };
    }
    command(f, entry, waking = false) {
      const list = f.model.moves;
      if (waking && entry.mask === 4) return list['WK+3'];
      return list[(entry.direction ? entry.direction + '+' : '') + entry.command] || list[entry.command];
    }
    begin(f, target, move) {
      if (move.cost && f.gauge < move.cost) return false;
      if (move.cost) {
        f.gauge -= move.cost;
        this.events.push({ type: 'drive', player: f.index, move, x: f.x, z: f.z });
      }
      f.attack = { move, started: this.clock, age: 0, hit: false, dir: away(target, f), startDistance: distance(f, target) };
      f.facing = f.attack.dir;
      f.side = 0;
      f.dash = 0;
      f.state = 'startup';
      return true;
    }
    advanceFighter(f, target) {
      const { relative, y } = f.held;
      f.guard = '';
      if (f.wake > 0) f.wake--;
      if (f.attack) {
        const attack = f.attack;
        const move = attack.move;
        attack.age = this.clock - attack.started;
        if (attack.age < move.startup + move.active + move.recovery) {
          f.state = attack.age < move.startup ? 'startup' : attack.age < move.startup + move.active ? 'active' : 'recovery';
          if (move.advance && attack.age > 0 && attack.age <= move.startup) {
            f.x += attack.dir[0] * move.advance / move.startup;
            f.z += attack.dir[1] * move.advance / move.startup;
          }
          if (attack.hit && move.chain && attack.age >= move.startup + move.active + 2) {
            const queued = f.buffer.find(entry => entry.command === move.chain && !entry.direction);
            if (queued) {
              f.buffer.splice(f.buffer.indexOf(queued), 1);
              this.begin(f, target, f.model.moves[move.chain]);
            }
          }
          return;
        }
        f.attack = null;
      }
      f.facing = away(target, f);
      if (f.air) {
        f.height += f.vertical / 60;
        f.vertical -= (12 + Math.max(0, f.combo - 3) * 3) / 60;
        f.state = 'air';
        if (f.height <= 0) {
          f.air = false;
          f.height = 0;
          f.down = 25;
          f.state = 'down';
        }
        return;
      }
      if (f.down > 0) {
        const kick = f.down <= 9 && f.buffer.find(entry => entry.mask === 4);
        if (kick) {
          const remainingDown = f.down;
          f.buffer.splice(f.buffer.indexOf(kick), 1);
          f.down = 0;
          f.wake = rules.wakeInvul;
          this.begin(f, target, f.model.moves['WK+3']);
          f.attack.remainingDown = remainingDown;
          return;
        }
        if (f.down <= 14 && (relative || y)) {
          const lateral = relative ? 0 : .047 * y;
          f.x += f.facing[0] * relative * .054 - Math.sin(this.yaw) * lateral;
          f.z += f.facing[1] * relative * .054 + Math.cos(this.yaw) * lateral;
        }
        if (--f.down === 0) f.wake = rules.wakeInvul;
        f.state = 'down';
        return;
      }
      if (f.stun > 0) {
        f.stun--;
        return;
      }
      if (f.combo) {
        f.combo = 0;
        f.bounced = false;
        f.wallUsed = false;
      }
      const button = f.buffer.shift();
      if (button) {
        const move = this.command(f, button);
        if (move && this.begin(f, target, move)) return;
      }
      const crouch = y === 1;
      const dash = !crouch && relative && Math.sign(f.dash) === relative;
      const stride = crouch ? 0 : dash ? Math.abs(f.dash) * .0066 : (relative === 1 ? f.model.speed[0] : f.model.speed[1]) / 60;
      const side = y === -1 ? -1 : !crouch && f.side > 0 ? 1 : 0;
      const lateral = side * f.model.speed[2] / 60 * (y === -1 && f.lastInput.y === -1 ? 1.55 : 2.2);
      if (f.side > 0) f.side--;
      if (f.dash) f.dash -= Math.sign(f.dash);
      f.x += f.facing[0] * relative * stride - Math.sin(this.yaw) * lateral;
      f.z += f.facing[1] * relative * stride + Math.cos(this.yaw) * lateral;
      f.state = crouch ? 'crouch' : side ? 'side' : relative ? 'move' : f.wake ? 'wake' : 'idle';
      f.guard = relative < 0 ? (crouch ? 'low' : 'stand') : '';
      f.walk += Math.abs(relative * stride) + Math.abs(lateral);
      const travelled = Math.hypot(relative * stride, lateral);
      if (travelled > 0) {
        const previous = f.locomotion;
        const alongView = Math.cos(this.yaw)*f.facing[0] + Math.sin(this.yaw)*f.facing[1];
        f.locomotion = {
          start: previous?.tick === this.clock - 1 ? previous.start : this.clock,
          tick: this.clock,
          forward: relative * stride / travelled,
          side: lateral * alongView / travelled
        };
      }
    }
    bounds(f) {
      const edge = rules.limit - .32;
      const touching = Math.abs(f.x) >= edge || Math.abs(f.z) >= edge;
      f.x = clamp(f.x, -edge, edge);
      f.z = clamp(f.z, -edge, edge);
      return touching;
    }
    separate(a, b) {
      const minimum = .63;
      for (let pass = 0; pass < 3; pass++) {
        const range = distance(a, b);
        if (range >= minimum) break;
        const [x,z] = away(a, b);
        const push = (minimum - range) * .5;
        a.x += x * push;
        a.z += z * push;
        b.x -= x * push;
        b.z -= z * push;
        this.bounds(a);
        this.bounds(b);
      }
    }
    presentationPosition(f) {
      const offset = f.visualPush;
      if (!offset) return { x: f.x, z: f.z, height: f.height };
      const time = this.clock + (this.phase === 'round-end' || this.phase === 'match-end' ? this.phaseTicks : 0);
      const t = clamp((time - offset.tick) / 8, 0, 1);
      const weight = 1 - t * t * (3 - 2 * t);
      return { x: f.x + offset.x * weight, z: f.z + offset.z * weight, height: f.height + offset.height * weight };
    }
    contactPoint(f, target, move, blocked = false) {
      const origin = this.presentationPosition(target);
      const [towardX,towardZ] = away(this.presentationPosition(f), origin);
      const [height,width] = target.model.size;
      const low = move.level === 'L', high = move.level === 'H';
      const stance = { glasses: .072, judo: .139, hood: .112, band: .066 }[target.model.look];
      const crouch = target.state === 'crouch' || target.guard === 'low';
      let y = high ? 1.69 : 1.38;
      if (move.animation === 'round') y = high ? 1.56 : 1.36;
      if (move.animation === 'kick') y = 1.04;
      if (move.animation === 'body') y = 1.20;
      if (move.animation === 'lift') y = 1.51;
      if (low) y = .31;
      if (blocked && !low) y = high ? 1.59 : 1.34;
      const radius = width * (blocked ? .26 : low ? .24 : high ? .124 : move.animation === 'kick' ? .11 : .15);
      const lateral = width * (low ? -.135 : blocked ? -.105 : 0);
      const elevation = target.down ? .20 : y - (low ? 0 : stance + (crouch ? .24 : 0));
      return { x: origin.x + towardX * radius - towardZ * lateral, z: origin.z + towardZ * radius + towardX * lateral,
        y: origin.height + height * elevation };
    }
    collision(f, target) {
      const attack = f.attack;
      if (!attack || attack.hit || f.state !== 'active' || target.wake) return null;
      const { move } = attack;
      if (target.down && !move.ground) return null;
      if (move.level === 'T' && (target.down || target.air)) return null;
      if (move.level === 'H' && target.state === 'crouch') return null;
      if (move.level === 'L' && target.height > .23) return null;
      const [u, v] = move.track ? away(target, f) : attack.dir;
      const dx = target.x - f.x;
      const dz = target.z - f.z;
      if (dx * u + dz * v < .22 || distance(f, target) > move.range ||
          Math.abs(dx * v - dz * u) > (move.track ? .71 : move.level === 'T' ? .33 : .39)) return null;
      const canGuard = !target.attack && !target.air && !target.down &&
        (!target.stun || target.state === 'guard');
      const heldGuard = target.stun && target.state === 'guard'
        ? target.held.relative < 0 ? (target.held.y === 1 ? 'low' : 'stand') : ''
        : target.guard;
      const blocked = canGuard && (move.level === 'L' ? heldGuard === 'low' : move.level !== 'T' && heldGuard === 'stand');
      return { f, target, move, blocked, point: this.contactPoint(f, target, move, blocked),
        counter: target.state === 'startup' && !!move.counter };
    }
    applyContact({ f, target, move, blocked, counter, point = this.contactPoint(f, target, move, blocked) }) {
      if (f.attack) {
        f.attack.hit = true;
        f.attack.contact = point;
      }
      this.freeze = Math.max(this.freeze, move.hitstop);
      if (move.level === 'T') {
        this.throw = { f, target, move, until: this.clock + rules.throwWindow };
        target.attack = null;
        f.state = target.state = 'throw';
        this.events.push({ type: 'throw', player: f.index, move, ...point });
        return;
      }
      if (blocked) {
        target.guardContact = { tick: this.clock, point, level: move.level };
        const remaining = move.recovery + move.startup + move.active - 1 - f.attack.age;
        target.stun = Math.max(1, remaining + move.guard);
        target.state = 'guard';
        target.stats.blocks++;
        target.gauge = Math.min(100, target.gauge + rules.gains.guard);
        this.lastContact = { move, outcome: '가드', advantage: target.stun - remaining, target: target.index };
        this.events.push({ type: 'guard', player: f.index, ...point });
        return;
      }
      this.damage(f, target, move, counter, point);
    }
    damage(f, target, move, counter, point) {
      const original = this.presentationPosition(target);
      const crouched = target.state === 'crouch' || target.guard === 'low';
      const airborne = target.air;
      const comboIndex = Math.min(target.combo, rules.comboScaling.length - 1);
      const amount = Math.max(1, Math.round(move.damage * (airborne ? rules.comboScaling[comboIndex] : 1) * (counter ? 1.1 : 1)));
      target.hp = Math.max(this.config.mode === 'training' ? 1 : 0, target.hp - amount);
      target.lastDamage = this.clock;
      target.gauge = Math.min(100, target.gauge + rules.gains.hurt);
      if (!move.cost) f.gauge = Math.min(100, f.gauge + rules.gains.hit);
      target.attack = null;
      target.dash = 0;
      target.side = 0;
      target.combo++;
      target.stun = move.hitstun + (counter ? move.counterStun || 5 : 0);
      target.state = 'hit';
      target.stunFrom = f.index;
      f.stats.hits++;
      f.stats.damage += amount;
      f.stats.maxCombo = Math.max(f.stats.maxCombo, target.combo);
      const [dx, dz] = away(target, f);
      const push = move.wall ? .56 : move.knock ? .44 : .18;
      target.x += dx * push;
      target.z += dz * push;
      const wall = this.bounds(target) && !target.wallUsed && (move.wall || airborne);
      if (wall) {
        target.wallUsed = true;
        target.stun += 8;
      }
      if (move.launcher && target.combo <= 7 && (!airborne || !target.bounced)) {
        if (!airborne) target.launchTick = this.clock;
        target.bounced = airborne || target.bounced;
        target.air = true;
        target.height = Math.max(.09, target.height);
        target.vertical = airborne ? 2.5 : 4.35;
        target.state = 'air';
        target.stun = 0;
      } else if (move.knock && !airborne) {
        target.down = 38;
        target.stun = 0;
        target.state = 'down';
      } else if (airborne) {
        target.stun = 0;
      }
      target.visualPush = { tick: this.clock, crouched, x: original.x - target.x, z: original.z - target.z,
        height: original.height - target.height };
      const remaining = f.attack
        ? Math.max(0, move.recovery + move.startup + move.active - 1 - f.attack.age)
        : 0;
      this.lastContact = { move, amount, combo: target.combo, outcome: wall ? '벽 충돌' : counter ? '카운터' : '적중',
        advantage: target.air || target.down ? null : target.stun - remaining, target: target.index };
      this.events.push({ type: wall ? 'wall' : 'hit', player: f.index, counter, amount, combo: target.combo,
        strong: move.damage >= 18, ...point });
    }
    handleThrow() {
      const { f, target, move, until } = this.throw;
      const mask = move.tech === 1 ? 1 : 2;
      const tech = target.buffer.findIndex(entry => entry.mask === mask);
      if (tech !== -1 || this.clock >= until) {
        this.throw = null;
        if (tech !== -1) {
          target.buffer.splice(tech, 1);
          for (const who of [f, target]) {
            who.attack = null;
            who.state = 'tech';
            who.stun = 14;
            who.x -= who.facing[0] * .19;
            who.z -= who.facing[1] * .19;
            this.bounds(who);
          }
          this.lastContact = { move, outcome: '잡기 풀기', target: target.index };
          this.events.push({ type: 'tech', player: target.index, x: target.x, z: target.z, y: 1.2 });
        } else {
          this.damage(f, target, move, false, { x: target.x, z: target.z, y: .37 });
          f.attack = null;
          f.state = 'recovery';
          f.stun = move.recovery;
          this.freeze = 7;
        }
      }
    }
    evaluateRound() {
      if (this.config.mode === 'training') {
        if (this.training.recover) {
          for (const f of this.fighters) {
            if (this.clock - f.lastDamage >= 115 && !f.attack) f.hp = Math.min(rules.health, f.hp + 3);
          }
        }
        if (this.training.autoCharge && this.clock % 9 === 0) {
          for (const f of this.fighters) f.gauge = Math.min(100,f.gauge+4);
        }
        return;
      }
      const [a,b] = this.fighters;
      if (a.hp > 0 && b.hp > 0 && this.remaining > 0) return;
      if (!a.hp) a.state = 'ko';
      if (!b.hp) b.state = 'ko';
      this.roundWinner = a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1;
      if (this.roundWinner !== null) {
        this.fighters[this.roundWinner].wins++;
        this.validRounds++;
      }
      this.phase = 'round-end';
      this.phaseTicks = 0;
      this.events.push({ type: 'round-end', winner: this.roundWinner, timeout: this.remaining === 0 });
    }
    step(inputs = [neutral, neutral]) {
      this.frame++;
      if (this.phase === 'match-end') return;
      if (this.phase === 'ready') {
        if (++this.phaseTicks >= 100) {
          this.phase = 'fight';
          this.events.push({ type: 'fight' });
        }
        return;
      }
      if (this.phase === 'round-end') {
        if (++this.phaseTicks < 124) return;
        const index = this.fighters.findIndex(f => f.wins >= this.config.wins);
        if (index >= 0 || this.validRounds >= this.config.wins * 2 - 1 || this.round >= this.config.wins * 2 + 1) {
          this.winner = index < 0 ? null : index;
          this.phase = 'match-end';
          this.events.push({ type: 'match-end', winner: this.winner });
          return;
        }
        this.round++;
        this.startRound();
        return;
      }
      const [a,b] = this.fighters;
      const opponentInput = this.config.mode === 'cpu' ? (this.freeze ? b.lastInput : this.cpu())
        : this.config.mode === 'training' ? this.trainingInput(inputs[1] || neutral) : inputs[1] || neutral;
      this.sample(a, inputs[0] || neutral);
      this.sample(b, opponentInput);
      if (this.freeze > 0) {
        this.freeze--;
        return;
      }
      this.clock++;
      this.tickCameraAxis();
      if (Number.isFinite(this.remaining)) this.remaining--;
      if (this.throw) {
        this.handleThrow();
      } else {
        this.advanceFighter(a, b);
        this.advanceFighter(b, a);
        this.bounds(a);
        this.bounds(b);
        this.separate(a, b);
        const hits = [this.collision(a,b), this.collision(b,a)].filter(Boolean);
        const striking = hits.some(hit => hit.move.level !== 'T');
        for (const hit of hits) {
          if (hit.move.level === 'T' && (striking || this.throw)) continue;
          if (hits.length === 2 && hits.every(candidate => candidate.move.level === 'T')) {
            a.attack = b.attack = null;
            a.stun = b.stun = 12;
            a.state = b.state = 'tech';
            this.events.push({ type: 'tech', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: 1.15 });
            break;
          }
          this.applyContact(hit);
        }
      }
      this.evaluateRound();
    }
    drainEvents() { return this.events.splice(0); }
    snapshot() {
      return [this.frame, this.clock, this.phase, this.round, this.remaining, this.freeze, this.seed,
        ...this.fighters.map(f => [f.x, f.z, f.height, f.hp, f.gauge, f.wins, f.state, f.attack?.move.id, f.attack?.age])];
    }
  }
  const core = { Match, neutral };
  if (typeof module === 'object') module.exports = core;
  else globalThis.SchoolCombat = core;
})();
