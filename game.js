import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';

/* ==========================================================================
   CONSTANTS & ROUTE DATA (from Bus16/code/duty.gd, drive.gd, game.gd)
   ========================================================================== */
const STOPS = [
  'Mettupalayam', 'Karamadai', 'Periyamathampalayam', 'Veerapandi Pirivu',
  'Periyanaickenpalayam', 'Narasimhanaickenpalayam', 'Thudiyalur',
  'GN Mills', 'Kavundampalayam', 'Gandhipuram'
];
const TAMIL = [
  'மேட்டுப்பாளையம்', 'காரமடை', 'பெரியமத்தம்பாளையம்', 'வீரபாண்டி பிரிவு',
  'பெரியநாயக்கன்பாளையம்', 'நரசிம்மநாயக்கன்பாளையம்', 'துடியலூர்',
  'ஜி.என். மில்ஸ்', 'கவுண்டம்பாளையம்', 'காந்திபுரம்'
];
const POINTS = [0, 4860, 7290, 9234, 11178, 14094, 17010, 18630, 19872, 21870];
const FARE_POINTS = [0, 8100, 12150, 15390, 18630, 23490, 28350, 31050, 33120, 36450];
const LAST = 9;

const TOP = [0, 18, 34, 54, 80, 115, 150];
const LIMITS = [120, 130, 140, 150];
const TRACK_END = -2340;
const BACKUP_SPACE = 12;
const MASS_EMPTY = 9650;
const WHEELBASE = 5.974;
const HUMP_LENGTH = 3.6;
const HUMP_HEIGHT = 0.112;
const TOWN_HUMPS = [-24, -178, 68, 185];
const INSPECTION = 4.0;
const LIFT = 1.0;

const VIEWS = [
  'Cockpit', 'Front exterior', 'Chase', 'Left side', 'Right side',
  'Passenger aisle', 'Roof', 'Rear window', 'Terminal aerial',
  'Driver side', 'Pedals', 'Cluster', 'Front cabin'
];

const SHOPS = [
  'FILTER COFFEE', 'MOBILE CARE', 'NILGIRI BAKES', 'FRESH MART',
  'TEXTILES', 'PHARMACY', 'MEALS', 'BOOK STALL'
];
const PAINT = ['#b03c38', '#187471', '#dd8536', '#365676', '#79629e', '#008863', '#bb4531', '#31708d'];
const CLOTH = ['#e35c38', '#9b4484', '#408bda', '#d58b30', '#219573', '#c44870', '#3d5b91', '#ba4631', '#749246', '#d55675'];
const SEATS_X = [-1.092, -0.612, 0.612, 1.092, 1.572];
const SEAT_ROWS_Z = [1.23, 3.14, 4.0, 4.86, 5.72, 6.58, 7.44, 8.23];

const HEADINGS = [
  'Game sound', 'Traffic density', 'Weather', 'Day / night',
  'Side mirrors', 'Camera movement', 'Speed limit', '3D graphics', 'Frame cap'
];
const OPT_KEYS = ['volume', 'traffic', 'weather', 'sun', 'mirrors', 'shake', 'limit', 'graphics', 'fps'];
const CHOICES = [
  ['Off', '25%', '50%', '75%', '100%'],
  ['Off', 'Low', 'Medium', 'High'],
  ['Clear', 'Overcast', 'Rain', 'Fog'],
  ['Auto', 'Day', 'Sunset', 'Night'],
  ['Off', 'On'],
  ['Reduced', 'Normal'],
  ['120 km/h', '130 km/h', '140 km/h', '150 km/h'],
  ['Lite', 'Balanced', 'Sharp'],
  ['30 FPS', '60 FPS']
];

const SAVE_KEY = 'busvaazhkai_016_web_save';

/* ==========================================================================
   MATH & HELPERS
   ========================================================================== */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const fposmod = (x, m) => ((x % m) + m) % m;
const wrapf = (x, lo, hi) => lo + fposmod(x - lo, hi - lo);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const moveToward = (cur, target, maxDelta) => {
  if (Math.abs(target - cur) <= maxDelta) return target;
  return cur + Math.sign(target - cur) * maxDelta;
};
const remap = (v, a, b, c, d) => c + ((v - a) / (b - a)) * (d - c);
const deg2rad = (d) => (d * Math.PI) / 180;

function seatPos(n) {
  if (n >= 40) return new THREE.Vector3(-0.48 + (n - 40) * 0.48, 0, 9.88);
  return new THREE.Vector3(SEATS_X[n % 5], 0, SEAT_ROWS_Z[Math.floor(n / 5)]);
}

function makeSignTexture(text, bg = '#132f46', fg = '#fff8e7', width = 512, height = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, width - 8, height - 8);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fs = Math.floor(height * 0.56);
  ctx.font = `800 ${fs}px "Noto Sans", system-ui, sans-serif`;
  while (fs > 14 && ctx.measureText(text).width > width * 0.9) {
    fs -= 2;
    ctx.font = `800 ${fs}px "Noto Sans", system-ui, sans-serif`;
  }
  ctx.fillText(text, width / 2, height / 2 + 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ==========================================================================
   AUDIO ENGINE (Web Audio API loading assets/sounds/*.wav)
   ========================================================================== */
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.buffers = {};
    this.idleSrc = null;
    this.idleGain = null;
    this.pullSrc = null;
    this.pullGain = null;
    this.hornSrc = null;
    this.hornPlaying = false;
    this.volume = 1;
    this.muted = false;
    this.started = false;
  }

  async loadAll(onProgress) {
    const names = [
      'airhorn', 'bell', 'brake', 'coin', 'diesel', 'diesel_pull',
      'engine', 'error', 'finish', 'hump', 'print', 'whistle'
    ];
    this.raw = {};
    let done = 0;
    await Promise.all(
      names.map(async (name) => {
        try {
          const res = await fetch(`assets/sounds/${name}.wav`);
          if (res.ok) this.raw[name] = await res.arrayBuffer();
        } catch {
          /* ignore missing audio on restricted origins */
        }
        done++;
        if (onProgress) onProgress(done / names.length);
      })
    );
  }

  async unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      await Promise.all(
        Object.entries(this.raw || {}).map(async ([k, buf]) => {
          try {
            this.buffers[k] = await this.ctx.decodeAudioData(buf.slice(0));
          } catch {
            /* skip undecodable */
          }
        })
      );
      this.raw = null;
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    if (!this.started && this.buffers.diesel && this.buffers.diesel_pull) {
      this.started = true;
      this.idleGain = this.ctx.createGain();
      this.idleGain.gain.value = 0;
      this.idleGain.connect(this.master);
      this.idleSrc = this.ctx.createBufferSource();
      this.idleSrc.buffer = this.buffers.diesel;
      this.idleSrc.loop = true;
      this.idleSrc.connect(this.idleGain);
      this.idleSrc.start();

      this.pullGain = this.ctx.createGain();
      this.pullGain.gain.value = 0;
      this.pullGain.connect(this.master);
      this.pullSrc = this.ctx.createBufferSource();
      this.pullSrc.buffer = this.buffers.diesel_pull;
      this.pullSrc.loop = true;
      this.pullSrc.connect(this.pullGain);
      this.pullSrc.start();
    }
  }

  setVolume(vol, muted) {
    this.volume = vol;
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : vol, this.ctx.currentTime, 0.04);
    }
  }

  play(key, gain = 0.55) {
    if (this.muted || !this.ctx || !this.buffers[key]) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[key];
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.master);
    src.start();
  }

  playHorn() {
    if (this.muted || !this.ctx || !this.buffers.airhorn || this.hornPlaying) return;
    this.hornPlaying = true;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.airhorn;
    const g = this.ctx.createGain();
    g.gain.value = 0.65;
    src.connect(g);
    g.connect(this.master);
    src.onended = () => {
      this.hornPlaying = false;
    };
    this.hornSrc = src;
    src.start();
  }

  updateEngine(active, rpm, load, speed) {
    if (!this.ctx || !this.idleGain || !this.pullGain) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.idleGain.gain.setTargetAtTime(0, now, 0.08);
      this.pullGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const duck = this.hornPlaying ? 0.42 : 1.0;
    const idleVol = (0.14 + 0.06 * clamp(rpm / 2200, 0, 1)) * (1 - 0.55 * load) * duck;
    const pullVol = (0.28 * load + 0.06 * clamp(speed / 120, 0, 1)) * duck;
    const pitch = clamp(0.76 + (rpm - 720) / 2100, 0.68, 1.85);
    this.idleGain.gain.setTargetAtTime(idleVol, now, 0.06);
    this.pullGain.gain.setTargetAtTime(pullVol, now, 0.06);
    this.idleSrc.playbackRate.setTargetAtTime(pitch * 0.94, now, 0.06);
    this.pullSrc.playbackRate.setTargetAtTime(pitch, now, 0.06);
  }
}

/* ==========================================================================
   DUTY SIMULATION (from Bus16/code/duty.gd)
   ========================================================================== */
class Duty {
  constructor(startTime = 480, back = false, roam = false) {
    this.stops = [...STOPS];
    this.tamil = [...TAMIL];
    this.returning = back;
    this.free = roam;
    if (back) {
      this.stops.reverse();
      this.tamil.reverse();
    }
    this.fares = [];
    for (let i = 0; i <= LAST; i++) {
      const row = [];
      for (let j = 0; j <= LAST; j++) {
        const km = Math.abs(FARE_POINTS[back ? LAST - j : j] - FARE_POINTS[back ? LAST - i : i]) / 1000;
        row.push(i === j ? 0 : clamp(Math.round(5 + km * 0.56), 6, 23));
      }
      this.fares.push(row);
    }
    this.hail = 'none';
    this.gap = 0;
    this.pauseLeft = 0;
    this.extraId = -1;
    this.notices = [];
    this.riders = [];
    this.issued = [];
    this.stop = 0;
    this.phase = roam ? 'free' : 'boarding';
    this.clock = 0;
    this.mistakes = 0;
    this.missed = 0;
    this.cash = 0;
    this.upi = 0;
    this.xp = 0;
    this.count = 0;
    this.minutes = startTime;
    if (!roam) this.board();
  }

  at(i) { return POINTS[this.returning ? LAST - i : i]; }
  lengthM() { return Math.abs(this.at(Math.min(this.stop + 1, LAST)) - this.at(this.stop)); }
  duration() { return Math.max(1, this.lengthM() / 13.5); }
  peak() { return this.minutes >= 1020 && this.minutes < 1200; }
  fines() { return this.notices.reduce((s, n) => s + n.amount, 0); }
  pending() { return this.riders.filter((r) => !r.done).length; }
  rating() { return Math.max(1, 5 - this.missed - Math.ceil(this.mistakes / 3)); }
  salary() { return Math.max(0, 850 - 50 * this.missed - 10 * this.mistakes - this.fines()); }
  accuracy() { return Math.round((100 * this.issued.length) / Math.max(1, this.count + this.mistakes)); }
  timestamp() {
    const h = Math.floor(this.minutes / 60) % 24;
    const m = Math.floor(this.minutes) % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  board() {
    this.phase = 'boarding';
    this.clock = 2.4;
    const available = Array.from({ length: 44 }, (_, i) => i).filter(
      (s) => !this.riders.some((r) => r.seat === s)
    );
    const addCount = this.peak() ? available.length : Math.min(this.stop === 0 ? 5 : 3, available.length);
    for (let i = 0; i < addCount; i++) {
      let seatIdx = Math.floor(Math.random() * available.length);
      let seat = available[seatIdx];
      if (this.stop === 0 && i < 5) {
        const preset = [2, 6, 18, 25, 39][i];
        const found = available.indexOf(preset);
        if (found >= 0) {
          seat = preset;
          seatIdx = found;
        }
      }
      available.splice(seatIdx, 1);
      let dest = this.stop + 1 + Math.floor(Math.random() * (LAST - this.stop));
      if (i === 0) dest = LAST;
      else if (i === 1) dest = this.stop + 1;
      const cost = this.fares[this.stop][dest];
      const notes = [10, 20, 50, 100].filter((n) => n >= cost);
      let paid = notes[Math.floor(Math.random() * notes.length)];
      if (this.count === 0) paid = 50;
      this.riders.push({ id: this.count, seat, origin: this.stop, dest, paid, done: false, order: i });
      this.count++;
    }
  }

  callStop() {
    if (this.hail !== 'waiting' || this.gap > 96 || this.gap < 4 || this.riders.length >= 44) return false;
    this.hail = 'slowing';
    return true;
  }

  roadside(dt) {
    if (this.hail === 'waiting') {
      this.gap -= dt * 13.5;
      if (this.gap < -12) this.hail = 'missed';
    } else if (this.hail === 'slowing') {
      const delta = Math.min(this.gap + 2.2, dt * Math.min(13.5, Math.sqrt(Math.max(0, (this.gap + 2.2) * 10))));
      this.gap -= delta;
      this.clock -= delta / 13.5;
      if (this.gap <= -2.19) {
        this.hail = 'boarding';
        this.pauseLeft = 2.8;
        const freeSeats = Array.from({ length: 44 }, (_, i) => i).filter(
          (s) => !this.riders.some((r) => r.seat === s)
        );
        if (!freeSeats.length) {
          this.hail = 'missed';
          return true;
        }
        this.extraId = this.count;
        const dest = this.stop + 1 + Math.floor(Math.random() * (LAST - this.stop));
        this.riders.push({ id: this.count, seat: freeSeats[0], origin: this.stop, dest, paid: 50, done: false, order: 0 });
        this.count++;
      }
      return true;
    } else if (this.hail === 'boarding') {
      this.pauseLeft -= dt;
      if (this.pauseLeft <= 0) this.hail = 'taken';
      return true;
    }
    return false;
  }

  tick(dt) {
    if (this.phase === 'ready' || this.phase === 'complete' || this.free) return;
    this.clock = Math.max(0, this.clock - dt);
    if (this.clock > 0) return;
    if (this.phase === 'boarding') {
      this.phase = 'ready';
    } else if (this.phase === 'moving') {
      this.stop++;
      this.phase = 'leaving';
      this.clock = 1.5;
    } else if (this.phase === 'leaving') {
      const stay = [];
      for (const p of this.riders) {
        if (p.dest === this.stop) {
          if (!p.done) this.missed++;
        } else stay.push(p);
      }
      this.riders = stay;
      if (this.stop === LAST) this.phase = 'complete';
      else this.board();
    }
  }

  depart() {
    if (this.phase !== 'ready') return false;
    this.phase = 'moving';
    this.clock = this.duration();
    this.gap = 148 + ((this.stop * 73) % 180);
    this.hail = this.riders.length < 44 ? 'waiting' : 'full';
    return true;
  }

  issue(p, dest, change, digital = false) {
    if ((this.phase !== 'ready' && this.phase !== 'moving') || !this.riders.includes(p) || p.done) {
      return 'Ticket unavailable';
    }
    const fare = this.fares[p.origin][p.dest];
    if (dest !== p.dest || (!digital && change !== p.paid - fare)) {
      this.mistakes++;
      this.xp = Math.max(0, this.xp - 2);
      return dest !== p.dest ? 'Check destination' : 'Check your change';
    }
    if (digital) this.upi += fare;
    else this.cash += fare;
    this.xp += 10;
    p.done = true;
    this.issued.push([p.id, p.origin, dest, fare, digital ? 'UPI' : 'Cash']);
    return '';
  }
}

/* ==========================================================================
   VEHICLE DYNAMICS (from Bus16/code/drive.gd)
   ========================================================================== */
class Vehicle {
  constructor() {
    this.speedCap = 150;
    this.engineLoad = 0;
    this.previousView = 2;
    this.directionMode = 0;
    this.autoShift = true;
    this.handbrake = false;
    this.analog = 0;
    this.dragging = false;
    this.pos = { x: -4, y: 36 };
    this.heading = 0;
    this.lateral = 0;
    this.acceleration = 0;
    this.roll = 0;
    this.dip = 0;
    this.speed = 0;
    this.gear = 0;
    this.offset = 0;
    this.distance = 0;
    this.doors = true;
    this.head = false;
    this.rgb = false;
    this.indicator = 0;
    this.wipe = false;
    this.held = new Set();
    this.camera = 2;
    this.rpm = 720;
    this.steer = 0;
    this.penalties = 0;
    this.wet = false;
    this.angle = 0;
    this.front = 0;
    this.rear = 0;
    this.lift = 0;
    this.springF = 0;
    this.springR = 0;
    this.velF = 0;
    this.velR = 0;
    this.leanRate = 0;
    this.brakeLamp = false;
    this.shiftWait = 0;
    this.bumpGap = 999;
    this.gateGap = 999;
    this.gateTimer = 0;
    this.gateLeg = -1;
    this.gateSide = 0;
    this.checks = 0;
    this.strikes = 0;
    this.rough = 0;
    this.lastHit = -1;
    this.impactSound = false;
    this.notice = '';
    this.waiting = false;
    this.rush = false;
    this.aiSpeed = 13.5;
  }

  cleared() { return this.gateTimer >= INSPECTION + LIFT; }
  stoppingDistance() {
    const s = this.speed / 3.6;
    return s * 0.32 + (s * s) / (2 * (this.wet ? 3.3 : 4.1));
  }
  profile(delta) {
    if (Math.abs(delta) >= HUMP_LENGTH * 0.5) return 0;
    return HUMP_HEIGHT * (0.5 + 0.5 * Math.cos((delta * Math.PI * 2) / HUMP_LENGTH));
  }

  onStreet(x, y) {
    if (y < -240 && y >= TRACK_END && Math.abs(x) < 9.3) return true;
    if (Math.max(Math.abs(x), Math.abs(y)) > 249) return false;
    return Math.min(Math.abs(wrapf(x, -60, 60)), Math.abs(wrapf(y, -60, 60))) < 9.3;
  }

  rollFree(meters) {
    const theta = this.heading + (meters * Math.tan(this.angle)) / 6.7;
    const fx = Math.sin(theta);
    const fz = -Math.cos(theta);
    const cx = this.pos.x + fx * meters;
    const cy = this.pos.y + fz * meters;
    for (const dist of [-5, -2, 1, 5]) {
      if (!this.onStreet(cx + fx * dist, cy + fz * dist)) {
        this.speed = 0;
        this.acceleration = 0;
        return 0;
      }
    }
    this.pos.x = cx;
    this.pos.y = cy;
    this.heading = wrapf(theta, -Math.PI, Math.PI);
    return meters;
  }

  selectDrive(mode) {
    if (this.speed > 0.05 && mode !== this.directionMode) return 'Brake to a stop first';
    if (mode === -1 && this.directionMode !== -1) {
      this.previousView = this.camera;
      this.camera = 7;
    } else if (mode !== -1 && this.directionMode === -1 && this.camera === 7) {
      this.camera = this.previousView;
    }
    if (mode !== this.directionMode) {
      this.shiftWait = 0;
      this.acceleration = 0;
    }
    if (mode === this.directionMode && mode === 1 && this.gear > 0) {
      this.autoShift = true;
      return 'Drive';
    }
    this.directionMode = mode;
    this.autoShift = true;
    this.gear = Math.abs(mode);
    if (mode < 0) return this.doors ? 'Reverse selected • Close doors first' : 'REVERSE • W to back up';
    return mode === 0 ? 'Neutral' : 'Drive';
  }

  command(k, d) {
    switch (k) {
      case 'open':
        if (this.speed > 0.05) return 'Brake to a full stop';
        this.speed = 0;
        this.acceleration = 0;
        if (d.phase === 'boarding' || d.phase === 'leaving') return 'Wait for passengers';
        if (d.phase === 'moving') {
          if (this.distance > 12) return 'Move closer to the stop';
          d.clock = 0;
          d.tick(0);
          this.doors = true;
          if (this.directionMode < 0) this.selectDrive(1);
          this.distance = 0;
          return 'Passengers alighting';
        }
        this.doors = !this.doors;
        return this.doors ? 'Doors open' : 'Doors locked';
      case 'up':
      case 'down': {
        if (!this.held.has('clutch')) return 'Hold C (Clutch) to shift';
        if (this.directionMode < 0) {
          if (this.speed > 0.05) return 'Brake before shifting out of R';
          this.selectDrive(0);
          return 'Neutral';
        }
        if (this.gear === 0 && k === 'down') return this.selectDrive(-1);
        const n = clamp(this.gear + (k === 'up' ? 1 : -1), 0, TOP.length - 1);
        if (n > 0 && this.speed > TOP[n] + 3) return 'Brake before downshifting';
        this.gear = n;
        this.autoShift = false;
        this.directionMode = Math.sign(n);
        return `Gear ${n === 0 ? 'N' : n}`;
      }
      case 'light': this.head = !this.head; return this.head ? 'Headlights ON' : 'Headlights OFF';
      case 'rgb': this.rgb = !this.rgb; return this.rgb ? 'Cabin RGB ON' : 'Cabin RGB OFF';
      case 'wipe': this.wipe = !this.wipe; return this.wipe ? 'Wipers ON' : 'Wipers OFF';
      case 'left': this.indicator = this.indicator === -1 ? 0 : -1; return '';
      case 'right': this.indicator = this.indicator === 1 ? 0 : 1; return '';
    }
    return '';
  }

  roadInfo(d, driver) {
    const idx = d.free ? -2 : d.stop;
    if (this.gateLeg !== idx) {
      this.gateLeg = idx;
      this.gateTimer = 0;
      this.gateSide = 0;
      this.rush = false;
      this.waiting = false;
      this.aiSpeed = 13.5;
    }
    this.gateGap = 999;
    this.bumpGap = 999;
    if (d.free) {
      if (this.pos.x < 0 && this.pos.x > -11) {
        const az = this.pos.y + 72;
        if (this.gateSide === 0 || (Math.abs(az) > 24 && !this.cleared())) {
          this.gateSide = az >= 0 ? 1 : -1;
        }
        this.gateGap = this.gateSide * az - 5 - 6.15 * Math.abs(Math.cos(this.heading)) - 1.6 * Math.abs(Math.sin(this.heading));
      } else if (!this.cleared()) {
        this.gateSide = 0;
        this.gateTimer = 0;
        this.waiting = false;
      }
      if (Math.abs(wrapf(this.pos.x, -60, 60)) < 11 && Math.abs(Math.cos(this.heading)) > 0.6) {
        for (const z of TOWN_HUMPS) {
          const distTo = (this.pos.y - z) / Math.cos(this.heading) - 6.15;
          if (distTo > -13 && distTo < this.bumpGap) this.bumpGap = distTo;
        }
      }
    } else if (d.phase === 'moving') {
      const location = d.lengthM() - (driver ? this.distance : d.clock * 13.5);
      if (d.stop % 3 === 0) this.gateGap = 355 - location;
      this.bumpGap = 80 - location;
      if (this.bumpGap < -13) this.bumpGap = d.lengthM() - 125 - location;
    }
  }

  inspect(dt, d, driver) {
    this.roadInfo(d, driver);
    if (this.cleared()) return;
    if (this.gateGap > 9 || this.gateGap < -1) {
      this.gateTimer = 0;
      this.waiting = false;
      return;
    }
    if (!this.waiting && (driver ? this.speed : this.aiSpeed * 3.6) > 0.05) return;
    this.waiting = true;
    this.gateTimer = Math.min(INSPECTION + LIFT, this.gateTimer + dt);
    if (this.cleared()) {
      this.waiting = false;
      this.checks++;
      this.notice = 'Check complete • Proceed';
    }
  }

  impactGate(d) {
    if (this.speed > 5 && !this.rush) {
      this.strikes++;
      this.rush = true;
      this.notice = 'Hard stop at barricade';
      if (!d.free) {
        d.notices.push({ stop: d.stop, time: d.timestamp(), amount: 100, id: 0 });
        this.notice += ' −₹100';
      }
    }
    this.speed = 0;
    this.acceleration = 0;
    this.lateral = 0;
    this.waiting = true;
    this.brakeLamp = true;
  }

  sampleHumps(d) {
    const last = this.front;
    this.front = 0;
    this.rear = 0;
    if (d.free) {
      const ax = Math.sin(this.heading);
      const az = -Math.cos(this.heading);
      const fx = this.pos.x + ax * 3.75;
      const fz = this.pos.y + az * 3.75;
      const rx = this.pos.x - ax * 2.22;
      const rz = this.pos.y - az * 2.22;
      for (const z of TOWN_HUMPS) {
        if (Math.abs(wrapf(fx, -60, 60)) < 11) this.front = Math.max(this.front, this.profile(fz - z));
        if (Math.abs(wrapf(rx, -60, 60)) < 11) this.rear = Math.max(this.rear, this.profile(rz - z));
      }
    } else {
      this.front = this.profile(this.bumpGap + 2.38);
      this.rear = this.profile(this.bumpGap + 2.38 + WHEELBASE);
    }
    if (this.front > 0.025 && last <= 0.025) {
      this.impactSound = true;
      const hitKey = d.stop * 2 + (this.distance < 200 ? 1 : 0);
      if (this.speed > 20 && (d.free || this.lastHit !== hitKey)) {
        this.rough++;
        this.lastHit = hitKey;
        this.notice = 'Hard bump • Aim for 15 km/h';
        this.speed *= 0.92;
      }
    }
  }

  suspend(dt, d, lateralAccel) {
    const freq = 9.8 / Math.sqrt(1 + (67 * d.riders.length) / MASS_EMPTY);
    const weightTransfer = clamp(this.acceleration, -5, 2) * 0.017 * (this.directionMode < 0 ? -1 : 1);
    const ft = this.front + weightTransfer;
    const rt = this.rear - weightTransfer * 0.72;
    const targetRoll = clamp(lateralAccel * 0.012, -0.058, 0.058);
    const count = clamp(Math.ceil(dt * 90), 1, 12);
    const h = Math.min(dt, 0.125) / count;
    for (let n = 0; n < count; n++) {
      this.velF += h * (freq * freq * (ft - this.springF) - 1.05 * freq * this.velF);
      this.velR += h * (freq * freq * (rt - this.springR) - 1.05 * freq * this.velR);
      this.springF += this.velF * h;
      this.springR += this.velR * h;
      this.leanRate += h * ((targetRoll - this.roll) * 53 - 9.7 * this.leanRate);
      this.roll += this.leanRate * h;
    }
    this.lift = (this.springF + this.springR) * 0.5;
    this.dip = Math.atan2(this.springF - this.springR, WHEELBASE);
  }

  serviceSeconds(dt, d) {
    this.inspect(dt, d, false);
    let goal = 13.5;
    if (!this.cleared() && this.gateGap < 65 && this.gateGap >= 0) {
      goal = Math.min(goal, Math.sqrt(Math.max(0, 4.8 * (this.gateGap - 3))));
    }
    if (this.bumpGap < 58 && this.bumpGap > -10) {
      goal = Math.min(goal, Math.sqrt(15 + 4.7 * Math.max(0, this.bumpGap - 3)));
    }
    const old = this.aiSpeed;
    this.aiSpeed = moveToward(this.aiSpeed, goal, dt * (goal < old ? 3.2 : 1.4));
    if (this.waiting) this.aiSpeed = 0;
    this.acceleration = clamp((this.aiSpeed - old) / Math.max(0.001, dt), -4, 1.6);
    this.brakeLamp = this.acceleration < -0.4 || this.waiting;
    let advance = dt * this.aiSpeed;
    if (!this.cleared() && this.gateGap < 500 && advance >= this.gateGap && this.gateGap >= 0) {
      advance = this.gateGap;
      this.aiSpeed = 0;
    }
    return advance / 13.5;
  }

  step(dt, d) {
    const steps = clamp(Math.ceil((this.speed * dt) / 2.52), 1, 8);
    let traveled = 0;
    for (let i = 0; i < steps; i++) {
      traveled += this.integrateDrive(dt / steps, d);
    }
    return traveled;
  }

  integrateDrive(dt, d) {
    this.inspect(dt, d, true);
    const gas = this.held.has('gas');
    const brake = this.handbrake || this.held.has('brake');
    const clutch = this.held.has('clutch');
    const dir = (this.held.has('east') ? 1 : 0) - (this.held.has('west') ? 1 : 0);
    const s = this.speed / 3.6;
    const turn = this.dragging ? this.analog : dir;
    this.steer = moveToward(this.steer, turn, dt * (Math.abs(turn) < 0.01 ? 3.6 : 3.35));
    this.angle = this.steer * Math.min(0.55, Math.atan2(6.7 * (this.wet ? 3.35 : 4.35), Math.max(0.1, s * s)));
    this.shiftWait = Math.max(0, this.shiftWait - dt);
    if (this.autoShift && this.directionMode === 1 && this.shiftWait <= 0) {
      const prev = this.gear;
      if (this.gear > 0 && this.gear < TOP.length - 1 && this.speed >= TOP[this.gear] - 0.8) this.gear++;
      else if (this.gear > 1 && this.speed < TOP[this.gear - 1] * 0.75) this.gear--;
      if (this.gear !== prev) this.shiftWait = 0.32;
    }
    let power = gas && !brake && !clutch && this.gear > 0 && !this.doors && (this.gear === 1 || this.speed > TOP[this.gear - 1] * 0.32);
    if (d.phase === 'ready' && power) {
      d.depart();
      this.distance = d.lengthM();
      this.roadInfo(d, true);
    }
    if (d.phase !== 'moving' && !d.free) power = false;
    const mass = MASS_EMPTY + d.riders.length * 67;
    const revRatio = this.speed / Math.max(1, TOP[this.gear]);
    const torque = 1 - 0.23 * Math.pow((revRatio - 0.52) * 1.9, 2);
    const force = power && this.shiftWait <= 0 ? [0, 19900, 17650, 16000, 15200, 14500, 14200][this.gear] * torque : 0;
    const resistance = mass * 0.104 + 4.25 * s * s + mass * 0.018 * Math.abs(this.steer) * s;
    const pulling = power && this.shiftWait <= 0 && this.speed < this.speedCap - 0.08 && !this.waiting;
    this.engineLoad = moveToward(this.engineLoad, pulling ? 1 : (gas && (clutch || this.gear === 0) ? 0.5 : 0), dt * 5);
    let desired = (force - resistance) / mass;
    if (this.speed > this.speedCap) desired = Math.min(desired, -1.7);
    if (!power && !clutch && this.gear > 0) desired -= 0.12 + 0.28 * revRatio;
    if (brake) desired = -Math.min(this.wet ? 3.75 : 5.2, (this.handbrake ? 34000 : 55700) / mass);
    this.brakeLamp = brake || this.waiting;
    this.acceleration = moveToward(this.acceleration, desired, dt * (brake ? 15.5 : 5.4));
    if (this.waiting) {
      this.acceleration = 0;
      this.speed = 0;
    }
    const cap = this.directionMode < 0 ? 12 : Math.max(this.speedCap, this.speed - 6 * dt);
    this.speed = clamp(this.speed + this.acceleration * dt * 3.6, 0, cap);
    if (power) this.speed = Math.min(this.speed, Math.max(TOP[this.gear], this.speed - dt * 1.8));
    if (this.speed < 0.05 && !power) {
      this.speed = 0;
      this.acceleration = 0;
    }
    const wanted = this.gear && !clutch ? 720 + 1670 * revRatio : (gas ? 2220 : 720);
    this.rpm = moveToward(this.rpm, Math.min(wanted, 2800), dt * 3200);
    let moved = ((this.speed * dt) / 3.6) * (this.directionMode < 0 ? -1 : 1);
    let sideAccel = 0;
    if (d.free) {
      const px = this.pos.x, py = this.pos.y, ph = this.heading;
      moved = this.rollFree(moved);
      if (
        !this.cleared() && this.pos.x < 0 && this.pos.x > -11 &&
        Math.abs(this.pos.y + 72) < 5 + 6.15 * Math.abs(Math.cos(this.heading)) + 1.6 * Math.abs(Math.sin(this.heading))
      ) {
        this.pos.x = px; this.pos.y = py; this.heading = ph;
        this.impactGate(d);
        moved = 0;
      }
      sideAccel = (s * s * Math.tan(this.angle)) / 6.7;
    } else {
      const oldLat = this.lateral;
      this.lateral = moveToward(this.lateral, this.steer * Math.min(this.speed * 0.064, 2.35), dt * (this.wet ? 2.2 : 2.85));
      if (this.speed < 0.1) this.lateral = 0;
      this.offset = clamp(this.offset + this.lateral * dt * (this.directionMode < 0 ? -1 : 1), -0.55, 4.68);
      sideAccel = (this.lateral - oldLat) / Math.max(0.001, dt);
      if (d.phase === 'moving') {
        if (!this.cleared() && this.gateGap >= 0 && moved > this.gateGap) {
          moved = this.gateGap;
          this.impactGate(d);
        }
        if (moved > this.distance) {
          if (this.speed > 5) {
            this.penalties++;
            d.mistakes++;
          }
          moved = this.distance;
          this.speed = 0;
        }
        const limit = d.lengthM() + BACKUP_SPACE;
        if (this.distance - moved >= limit) {
          moved = this.distance - limit;
          this.speed = 0;
          this.acceleration = 0;
          if (gas) this.brakeLamp = true;
        }
        this.distance = clamp(this.distance - moved, 0, limit);
        d.clock = this.distance / 13.5;
      }
    }
    this.roadInfo(d, true);
    this.sampleHumps(d);
    this.suspend(dt, d, sideAccel);
    return moved;
  }
}

/* ==========================================================================
   TRAFFIC & ENCOUNTER SYSTEM (from Bus16/code/traffic.gd)
   ========================================================================== */
class Traffic {
  constructor() {
    this.PRICE = 100;
    this.INTERVAL = 2050;
    this.FIRST = 450;
    this.LANE = 4.2;
    this.cars = [];
    this.density = 4;
    this.elapsed = 0;
    this.junction = 0;
    this.line = this.FIRST;
    this.light = 0;
    this.remaining = 0;
    this.hit = -1;
    this.cooldown = 0;
    this.impact = 0;
    this.mode = '';
    this.progress = 0;
    this.enemy = 3;
    this.hp = 3;
    this.punch = 0;
    this.guard = 0;
    this.attack = 0;
    this.cycle = 0;
    this.outcome = '';
    this.message = '';
    this.lastLeg = -1;
    let seed = 752;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let lane = 0; lane < 4; lane++) {
      for (let i = 0; i < 4; i++) {
        const pace = [14.45, 18, 13.5, 16][lane] + (rand() * 1.2 - 0.6);
        const gap = [-95, -43, 64, 145][i] + lane * 7;
        this.cars.push({ gap, lane, pace, speed: pace, kind: (lane + i) % 3, delay: 0, slow: false });
      }
    }
  }

  enabled(i) { return i % 4 < this.density; }
  setDensity(n) {
    for (let i = 0; i < this.cars.length; i++) {
      if (i % 4 >= this.density && i % 4 < n) this.cars[i].gap = 85 + 5 * i;
    }
    this.density = n;
  }
  laneSeed() { return this.junction + Math.max(0, this.lastLeg) * 3; }
  lights(t) {
    const phase = fposmod(t + 17 * this.laneSeed(), 54);
    this.light = phase < 31 ? 0 : phase < 35 ? 1 : 2;
    this.remaining = [31, 35, 54][this.light] - phase;
  }
  crossing(d, moved, driver) {
    if (d.stop !== this.lastLeg) {
      this.lastLeg = d.stop;
      this.junction = 0;
      this.line = this.FIRST;
    }
    this.lights(this.elapsed);
    this.line -= moved;
    if (this.line <= 0) {
      if (driver && this.light === 2) {
        d.notices.push({ stop: d.stop, id: this.junction + 1, time: d.timestamp(), amount: this.PRICE });
        this.message = `Owner notice • Red light −₹${this.PRICE}`;
      }
      this.line += this.INTERVAL;
      this.junction++;
      this.lights(this.elapsed);
    }
  }

  tick(dt, d, v, moved, driver) {
    this.elapsed += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (d.phase === 'moving') this.crossing(d, moved, driver);
    let clearance = 0;
    if (driver) {
      if (d.phase !== 'moving') clearance = BACKUP_SPACE;
      else {
        const fromStop = d.lengthM() - v.distance;
        clearance = clamp(BACKUP_SPACE + Math.min(fromStop, 0), 0, BACKUP_SPACE);
        if (fromStop > 0) clearance *= 1 - smoothstep(0, 32, fromStop);
        clearance = Math.max(clearance, BACKUP_SPACE * (1 - smoothstep(12, 60, v.distance)));
      }
    }
    for (let i = 0; i < this.cars.length; i++) {
      if (!this.enabled(i)) continue;
      const a = this.cars[i];
      const forward = a.lane < 2;
      const sense = forward ? 1 : -1;
      let gap = 250;
      const x = a.lane * this.LANE - v.offset;
      if (forward) {
        if (Math.abs(x) > 2.65) a.delay = i % 2 === 0 ? 0.82 : 0.48;
        else a.delay = Math.max(0, a.delay - dt);
        if (a.delay === 0 && Math.abs(x) < 2.65 && a.gap < -9) gap = -a.gap - 15.8 - clearance;
        if (this.light !== 0 && this.line > a.gap + 1 && d.phase === 'moving') gap = Math.min(gap, this.line - a.gap - 4);
      } else if (this.light !== 0 && a.gap > this.line + 1 && d.phase === 'moving') {
        gap = Math.min(gap, a.gap - this.line - 4);
      }
      for (let j = 0; j < this.cars.length; j++) {
        if (!this.enabled(j)) continue;
        const b = this.cars[j];
        if (b.lane === a.lane && (b.gap - a.gap) * sense > 0) gap = Math.min(gap, (b.gap - a.gap) * sense - 6.9);
      }
      if (forward && !v.cleared() && v.gateGap < 150 && a.gap < -9) gap = Math.min(gap, -a.gap - 16);
      let goal = Math.min(a.pace, Math.sqrt(Math.max(0, 6.6 * gap)));
      if (v.bumpGap < 100 && a.gap < v.bumpGap + 4) {
        goal = Math.min(goal, Math.sqrt(16 + 5 * Math.max(0, v.bumpGap - a.gap - 3)));
      }
      a.slow = goal < a.speed - 0.1;
      a.speed = moveToward(a.speed, goal, dt * (a.slow ? 5.6 : 2.1));
      const step = Math.min(a.speed * dt, Math.max(0, gap + 0.3));
      const before = a.gap;
      a.gap += sense * step - moved;
      if (a.gap < -111 || a.gap > 171) {
        let newGap = a.gap < 0 ? 165 : -105;
        for (const b of this.cars) {
          if (b.lane === a.lane && Math.abs(b.gap - newGap) < 14) newGap += newGap > 0 ? -15 : 15;
        }
        a.gap = newGap;
        a.delay = 0;
        a.speed = a.pace;
        continue;
      }
      if (forward && driver && this.cooldown <= 0 && d.phase === 'moving' && Math.abs(x) < 2.51 && a.gap < 2.34 && a.gap > -14.58) {
        this.impact = Math.abs(a.speed - (v.speed / 3.6) * (v.directionMode < 0 ? -1 : 1)) + Math.abs(v.lateral);
        if (this.impact < 0.35 && before > 2.34) {
          a.gap = 2.36;
          continue;
        }
        this.hit = i;
        a.gap = before < -9 ? -14.6 : before > 1 ? 2.38 : before;
        v.speed = 0;
        v.lateral = 0;
        v.selectDrive(0);
        v.acceleration = 0;
        v.held.clear();
        this.mode = 'impact';
        this.outcome = before < -9 ? 'Rear impact' : before > 1 ? 'Front contact' : 'Side impact';
        return;
      }
    }
  }

  action(k) {
    if (k === 'resume_bus') {
      if (this.hit >= 0) {
        this.cars[this.hit].gap = -95;
        this.cars[this.hit].delay = 0;
      }
      this.mode = '';
      this.hit = -1;
      this.cooldown = 6;
      return;
    }
    if (k === 'get_out' && this.mode === 'impact') {
      this.mode = 'walk';
      this.progress = 0;
    } else if (k === 'fight' && this.mode === 'talk') {
      this.mode = 'fight';
      this.hp = 3;
      this.enemy = 3;
      this.cycle = 0;
      this.attack = 0;
      this.punch = 0;
      this.guard = 0;
    } else if (this.mode === 'fight') {
      if (k === 'block' && this.guard <= 0 && this.punch <= 0) this.guard = 0.65;
      if (k === 'strike' && this.punch <= 0 && this.guard <= 0) {
        this.punch = 0.67;
        if (this.cycle < 1.24) this.enemy--;
        if (this.enemy === 0) {
          this.mode = 'end';
          this.outcome = 'Other driver backed away';
        }
      }
    }
  }

  encounter(dt) {
    if (this.mode === 'walk') {
      this.progress = Math.min(1, this.progress + dt * 0.48);
      if (this.progress === 1) this.mode = 'talk';
    } else if (this.mode === 'fight') {
      this.cycle += dt;
      this.punch = Math.max(0, this.punch - dt);
      this.guard = Math.max(0, this.guard - dt);
      this.attack = Math.max(0, this.attack - dt);
      if (this.cycle >= 1.88) {
        this.cycle = 0;
        this.attack = 0.32;
        if (this.guard <= 0) this.hp--;
        if (this.hp === 0) {
          this.mode = 'end';
          this.outcome = 'You backed away';
        }
      }
    }
  }
}

/* ==========================================================================
   THREE.JS WORLD BUILDER
   ========================================================================== */
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#92d4f0');
scene.fog = new THREE.FogExp2('#92d4f0', 0);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 160);
const mirrorCamL = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 90);
const mirrorCamR = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 90);

const ambient = new THREE.AmbientLight('#fff7e2', 0.66);
scene.add(ambient);
const hemi = new THREE.HemisphereLight('#a6e0f2', '#48684a', 0.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff2d9', 1.12);
sun.position.set(28, 36, 22);
scene.add(sun);

// Shared geometries & materials
const geoBox = new THREE.BoxGeometry(1, 1, 1);
const geoOrb = new THREE.SphereGeometry(0.5, 12, 8);
const geoPipe = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const matCache = new Map();

function getMat(col, opts = {}) {
  const key = `${col}|${opts.emissive ? 1 : 0}|${opts.rough ?? 0.72}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(col),
    roughness: opts.rough ?? 0.72,
    metalness: opts.metal ?? 0.05,
    emissive: opts.emissive ? new THREE.Color(col) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissive ? 1.1 : 0
  });
  matCache.set(key, m);
  return m;
}

const EMIT_COLORS = new Set(['fffad6', 'ff9400', 'ff2923', '27ed88']);
function normHex(c) { return String(c).replace('#', '').toLowerCase(); }

// Batch builder helper mirroring Godot's b() / flush()
class Batcher {
  constructor(parent) {
    this.parent = parent;
    this.items = [];
  }
  b(x, y, z, w, h, l, col, shape = 'box', rotDeg = [0, 0, 0]) {
    this.items.push({ x, y, z, w, h, l, col: normHex(col), shape, rotDeg });
  }
  placard(text, x, y, z, yaw, width, bg = '#132f46', height = 0.8) {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    grp.rotation.y = yaw;
    const back = new THREE.Mesh(geoBox, getMat(bg));
    back.scale.set(width, height, 0.09);
    grp.add(back);
    const tex = makeSignTexture(text, bg.startsWith('#') ? bg : `#${bg}`, '#fff8e7', 512, Math.max(64, Math.round(512 * (height / width))));
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 0.98, height * 0.94),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    face.position.z = 0.052;
    grp.add(face);
    this.parent.add(grp);
  }
  flush() {
    const buckets = new Map();
    for (const it of this.items) {
      const k = `${it.shape}|${it.col}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(it);
    }
    const dummy = new THREE.Object3D();
    for (const [k, list] of buckets.entries()) {
      const [shape, col] = k.split('|');
      const geo = shape === 'orb' ? geoOrb : shape === 'pipe' ? geoPipe : geoBox;
      const mat = getMat(`#${col}`, { emissive: EMIT_COLORS.has(col) });
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(deg2rad(it.rotDeg[0]), deg2rad(it.rotDeg[1]), deg2rad(it.rotDeg[2]), 'YXZ');
        dummy.scale.set(it.w, it.h, it.l);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      this.parent.add(im);
    }
    this.items = [];
  }
}

// Custom GLSL Water Shader (ported from Bus16/art/water.gdshader)
const waterUniforms = { uTime: { value: 0 } };
const waterMaterial = new THREE.ShaderMaterial({
  uniforms: waterUniforms,
  side: THREE.DoubleSide,
  vertexShader: `
    varying vec2 vSurf;
    void main() {
      vSurf = position.xz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec2 vSurf;
    void main() {
      vec2 uv = vSurf;
      float w = sin(uv.y * 0.43 + sin(uv.x * 0.07 + uTime) * 1.3 + uTime * 1.2)
              + 0.52 * cos(uv.y * 0.70 - uv.x * 0.035 - uTime * 1.6);
      vec3 deep = mix(vec3(0.035, 0.27, 0.32), vec3(0.14, 0.54, 0.56), 0.5 + 0.35 * sin(uv.y * 0.033 + uv.x * 0.007));
      vec3 col = deep + vec3(0.42, 0.40, 0.37) * smoothstep(1.12, 1.51, w);
      gl_FragColor = vec4(col, 1.0);
    }
  `
});

// NSR Coach & world containers
const coachFrame = new THREE.Group(); // suspended body
scene.add(coachFrame);
const wheels = [];
const wheelHubs = [];
const doors = [];
const brakeLights = new THREE.Group();
const reverseLights = new THREE.Group();
const blinkGroups = [new THREE.Group(), new THREE.Group()];
const wiperArms = [new THREE.Group(), new THREE.Group()];
const headSpots = [];
const rgbRings = [];
const domeLight = new THREE.PointLight('#ffedcd', 0.4, 10);
domeLight.position.set(0, 2.18, 4);
coachFrame.add(domeLight);

const steeringWheelPivot = new THREE.Group();
const gearLever = new THREE.Group();
const seatedGroup = new THREE.Group();
coachFrame.add(seatedGroup);
const walkingGroup = new THREE.Group();
coachFrame.add(walkingGroup);

const scenery = new THREE.Group();
scene.add(scenery);
const outskirts = new THREE.Group();
scenery.add(outskirts);
const banks = new THREE.Group();
scenery.add(banks);
const landmarks = [];
const rainNodes = [];
const hills = new THREE.Group();
scene.add(hills);

const town = new THREE.Group();
town.visible = false;
scene.add(town);
const townZones = [];
const expressSections = [];

const serviceHump = new THREE.Group();
serviceHump.visible = false;
scene.add(serviceHump);
const station = new THREE.Group();
station.visible = false;
scene.add(station);
const gateArm = new THREE.Group();
const officerArm = new THREE.Group();
const beaconLights = new THREE.Group();
const goLights = new THREE.Group();

const stopBoard = new THREE.Group();
stopBoard.visible = false;
scene.add(stopBoard);
let stopBoardText = null;

const autos = [];
const junction = new THREE.Group();
junction.visible = false;
scene.add(junction);
const signalBulbs = [];

const hailStranger = new THREE.Group();
hailStranger.visible = false;
scene.add(hailStranger);

// Build NSR vinyl wrap geometry (exact port of Bus16/code/livery.gd)
function buildLiveryWrap(coachRoot, texture) {
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const vinyl = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.39,
    metalness: 0.08,
    side: THREE.DoubleSide
  });
  const STATIONS = [-5.79, -2.796, -2.16, -1.524, 3.004, 3.64, 4.276, 5.78];
  const PHOTO_X = [23, 128, 162, 197, 378, 413, 449, 511];
  const sampleX = (t) => {
    for (let i = 0; i < 7; i++) {
      if (t <= STATIONS[i + 1]) return remap(t, STATIONS[i], STATIONS[i + 1], PHOTO_X[i], PHOTO_X[i + 1]);
    }
    return 511;
  };
  const edge = (t) => {
    const dx = Math.min(Math.abs(t + 2.16), Math.abs(t - 3.64));
    if (dx >= 0.636) return 0.435;
    return 0.435 + 0.704 * Math.sqrt(Math.max(0, 1 - Math.pow(dx / 0.636, 2)));
  };
  const makePanels = (parent, side, a, b, isDoor = false) => {
    const knots = [a, b];
    for (const c of [-2.16, 3.64]) {
      for (let n = 0; n <= 24; n++) {
        const x = c + 0.636 * Math.cos((Math.PI * n) / 24);
        if (x > a && x < b) knots.push(x);
      }
    }
    knots.sort((p, q) => p - q);
    const pos = [];
    const norm = [];
    const uvs = [];
    const px = isDoor ? parent.position.x : 0;
    const py = isDoor ? parent.position.y : 0;
    const pz = isDoor ? parent.position.z : 0;
    for (let i = 0; i < knots.length - 1; i++) {
      if (knots[i + 1] - knots[i] < 0.00001) continue;
      const order = side > 0 ? [0, 2, 1, 2, 3, 1] : [0, 1, 2, 2, 1, 3];
      for (const corner of order) {
        const t = knots[i + (corner % 2)];
        const y = corner < 2 ? edge(t) : isDoor ? 1.412 : 1.665;
        const x = side * (isDoor ? 1.286 : 1.274);
        const low = lerp(494, 499, (t + 5.79) / 11.57);
        const u = sampleX(t) / 554;
        const v = remap(y, 0.435, 1.665, low, 428) / 554;
        pos.push(x - px, y - py, -t - pz);
        norm.push(side, 0, 0);
        uvs.push(u, v);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const mesh = new THREE.Mesh(g, vinyl);
    parent.add(mesh);
  };

  makePanels(coachRoot, 1, -5.79, 5.78);
  makePanels(coachRoot, -1, -5.79, -4.84);
  makePanels(coachRoot, -1, -3.94, 1.58);
  makePanels(coachRoot, -1, 2.48, 5.78);
  coachRoot.traverse((obj) => {
    if (obj.name === 'Door_Front') makePanels(obj, -1, 1.59, 2.47, true);
    if (obj.name === 'Door_Rear') makePanels(obj, -1, -4.83, -3.95, true);
  });
}

function buildInteriorAndExteriorDetails(fabricTex, roofTex) {
  const b = new Batcher(coachFrame);

  // Window headers, pinstripes, destination boards & grille
  for (const side of [-1, 1]) {
    const x = 0.24 + side * 1.626;
    b.b(x, 1.745, 4.27, 0.022, 0.425, 11.21, '102639');
    b.b(x, 1.979, 4.27, 0.024, 0.041, 11.22, 'ffc32f');
    b.b(x, 1.501, 4.27, 0.024, 0.042, 11.22, '0dd6e9');
    for (let i = 0; i < 7; i++) {
      b.b(
        x + side * 0.016, 1.753, 4.27 + (i % 2 ? 1 : -1) * (3.32 + 0.18 * i),
        0.018, 0.293, 0.092, i % 3 ? '00cee0' : 'ff3177', 'box', [22, 0, 0]
      );
    }
    b.placard('NSR KANNIPURA', x + 0.028 * side, 1.74, 4.19, side * Math.PI / 2, 3.8, '#0b2635', 0.38);
    b.b(0.24 + side * 1.43, 2.27, 4.43, 0.11, 0.065, 10.57, 'ffca37');
  }
  b.b(0.24, 1.85, -1.65, 2.96, 0.455, 0.081, '092434');
  b.placard('NSR KANNIPURA', 0.24, 1.84, -1.71, Math.PI, 2.65, '#092434', 0.35);
  b.b(0.24, 2.135, -1.604, 3.06, 0.077, 0.079, '0bd0ec');
  b.b(0.24, 1.212, 10.352, 2.68, 0.435, 0.062, '0b2635');
  b.placard('NSR KANNIPURA', 0.24, 1.212, 10.40, 0, 2.4, '#0b2635', 0.34);
  b.b(0.24, -0.116, -1.806, 1.73, 0.622, 0.075, '122331');
  for (let k = 0; k < 5; k++) b.b(0.24, -0.365 + k * 0.111, -1.856, 1.57, 0.028, 0.034, '93a8b7');
  b.b(0.24, -0.513, -1.851, 0.634, 0.147, 0.03, 'ffb41b');

  // Dashboard & cockpit
  b.b(0.24, 0.73, -1.395, 3.07, 0.45, 0.315, '171a1d');
  b.b(0.24, 0.96, -1.39, 3.07, 0.045, 0.32, '363a40');
  b.b(0.13, 0.39, -0.78, 0.73, 0.78, 0.88, '565b60');
  b.b(0.13, 0.793, -0.78, 0.74, 0.033, 0.88, 'aeb6bf');
  b.b(0, 2.17, -1.49, 2, 0.26, 0.12, '162837');
  b.placard('01   GANDHIPURAM', 0, 2.17, -1.41, 0, 1.85, '#162837', 0.22);

  // Driver seat
  b.b(1.12, 0.21, -0.31, 0.42, 0.42, 0.4, '171a1d');
  b.b(1.12, 0.457, -0.335, 0.554, 0.12, 0.532, '363a40');
  b.b(1.12, 0.888, -0.038, 0.536, 0.87, 0.12, '171a1d', 'box', [6, 0, 0]);
  b.b(1.12, 1.346, 0.012, 0.413, 0.27, 0.169, '363a40', 'orb');

  // Instrument pod
  b.b(1.12, 1.11, -1.18, 0.76, 0.35, 0.1, '35394e', 'box', [-22, 0, 0]);
  b.b(1.12, 1.11, -1.13, 0.72, 0.31, 0.02, '080b17', 'box', [-22, 0, 0]);

  // Passenger seats (44 seats)
  for (let i = 0; i < 44; i++) {
    const p = seatPos(i);
    b.b(p.x, 0.23, p.z, 0.059, 0.46, 0.06, '9baeb2', 'pipe');
    b.b(p.x, 0.42, p.z - 0.08, 0.463, 0.13, 0.45, '162837');
    b.b(p.x, 0.49, p.z - 0.08, 0.46, 0.085, 0.44, '2e92a3');
    b.b(p.x, 0.83, p.z + 0.132, 0.461, 0.74, 0.119, '156677', 'box', [6, 0, 0]);
    b.b(p.x, 1.107, p.z + 0.168, 0.464, 0.158, 0.131, '59a6aa', 'box', [6, 0, 0]);
    b.b(p.x, 1.142, p.z + 0.17, 0.467, 0.042, 0.136, 'f5b64c');
  }
  b.flush();

  // Fabric cushions using assets/textures/Krishna_fabric.png
  if (fabricTex) {
    fabricTex.colorSpace = THREE.SRGBColorSpace;
    const clothMat = new THREE.MeshStandardMaterial({ map: fabricTex, roughness: 0.85 });
    const sizes = [[0.67, 0.11, 0.92], [0.4, 0.12, 1.36], [0.08, 0.36, 1.36]];
    const pos = [[0.115, 0.83, -0.77], [-1.03, 0.51, -0.49], [-1.205, 0.74, -0.49]];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(geoBox, clothMat);
      m.scale.set(...sizes[i]);
      m.position.set(...pos[i]);
      coachFrame.add(m);
    }
  }

  // Headliner strip using assets/textures/Krishna_roof.png
  if (roofTex) {
    roofTex.colorSpace = THREE.SRGBColorSpace;
    const rMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.8, side: THREE.DoubleSide });
    const roofPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 10.6), rMat);
    roofPlane.rotation.x = Math.PI / 2;
    roofPlane.position.set(0.24, 2.38, 4.2);
    coachFrame.add(roofPlane);
  }

  // Steering wheel
  steeringWheelPivot.position.set(1.12, 0.955, -0.886);
  steeringWheelPivot.rotation.x = -0.84;
  const wheelTorus = new THREE.Mesh(new THREE.TorusGeometry(0.252, 0.02, 10, 32), getMat('#171a1d'));
  steeringWheelPivot.add(wheelTorus);
  for (const a of [0.16, Math.PI - 0.16, -Math.PI / 2]) {
    const sp = new THREE.Mesh(geoBox, getMat('#363a40'));
    sp.scale.set(0.2, 0.04, 0.025);
    sp.position.set(Math.cos(a) * 0.149, Math.sin(a) * 0.149, 0);
    sp.rotation.z = a;
    steeringWheelPivot.add(sp);
  }
  const hub = new THREE.Mesh(geoOrb, getMat('#171a1d'));
  hub.scale.set(0.2, 0.16, 0.08);
  steeringWheelPivot.add(hub);
  coachFrame.add(steeringWheelPivot);

  // Gear lever
  gearLever.position.set(0.531, 0.426, -0.468);
  const stick = new THREE.Mesh(geoPipe, getMat('#171a1d'));
  stick.scale.set(0.031, 0.42, 0.031);
  stick.position.y = 0.21;
  const knob = new THREE.Mesh(geoOrb, getMat('#171a1d'));
  knob.scale.set(0.089, 0.096, 0.087);
  knob.position.y = 0.42;
  gearLever.add(stick, knob);
  coachFrame.add(gearLever);

  // Brake & reverse lights
  const bL = new Batcher(brakeLights);
  for (const j of [-1, 1]) bL.b(0.24 + 1.34 * j, 0.05, 10.44, 0.24, 0.155, 0.075, 'ff2923');
  bL.b(0.24, 1.93, 10.416, 1.22, 0.075, 0.055, 'ff2923');
  bL.flush();
  coachFrame.add(brakeLights);

  const rL = new Batcher(reverseLights);
  for (const j of [-1, 1]) rL.b(0.24 + 1.34 * j, -0.21, 10.44, 0.24, 0.155, 0.075, 'fffad6');
  rL.flush();
  coachFrame.add(reverseLights);

  // Headlights, wipers, indicators
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    const spot = new THREE.SpotLight('#fff7d3', 18, 52, deg2rad(28), 0.35, 1.2);
    spot.position.set(0.24 + s * 1.12, 0.12, -1.94);
    spot.target.position.set(0.24 + s * 1.12, -2.5, -24);
    coachFrame.add(spot, spot.target);
    headSpots.push(spot);

    wiperArms[i].position.set(0.24 + s * 0.82, 1, -1.574);
    const wb = new Batcher(wiperArms[i]);
    wb.b(0, 0.456, 0, 0.021, 0.901, 0.026, '162837');
    wb.b(0, 0.633, 0, 0.035, 0.59, 0.033, '162837');
    wb.flush();
    coachFrame.add(wiperArms[i]);

    const ib = new Batcher(blinkGroups[i]);
    for (const z of [-1.83, 10.48]) ib.b(0.24 + s * 1.45, 0.16, z, 0.22, 0.155, 0.048, 'ff9400');
    ib.flush();
    coachFrame.add(blinkGroups[i]);
  }

  // RGB cabin rings
  for (let i = 0; i < 5; i++) {
    const ringMat = new THREE.MeshBasicMaterial({ color: '#ff00ff' });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.028, 8, 24), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.05, 2.34, 1 + i * 1.92);
    ring.visible = false;
    coachFrame.add(ring);
    rgbRings.push(ring);
  }
}

function buildScenicWorld(standObj) {
  // Base road & grass banks
  const base = new Batcher(scenery);
  base.b(0, -1.2, 0, 19, 0.15, 320, '546371');
  for (const s of [-1, 1]) {
    for (let i = 0; i < 76; i++) {
      const z = -152 + i * 4;
      if (s === 1) base.b(0, -1.114, z, 0.18, 0.02, 4, 'ffc244');
      base.b(s * 4.2, -1.115, z, 0.12, 0.02, 2, 'fffad6');
      base.b(8.65 * s, -1.11, z, 0.14, 0.02, 2, 'fffad6');
    }
  }
  base.flush();

  const bankB = new Batcher(banks);
  for (const s of [-1, 1]) bankB.b(16 * s, -1.22, 0, 13, 0.13, 320, '87ac69');
  bankB.flush();

  const outB = new Batcher(outskirts);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 36; i++) {
      const z = -143 + i * 8;
      if (i % 4 === 0) {
        outB.b(13 * s, 2.3, z, 0.19, 7.3, 0.19, '6c7167', 'pipe');
        outB.b(13 * s, 5.66, z, 0.05, 0.05, 32, '343545');
        outB.b(13 * s, 5.22, z, 0.05, 0.05, 32, '343545');
      }
      if (i % 3 === 0) {
        outB.b(16 * s, 2, z, 8, 6, 7, ['efad67', 'd2c27e', 'b45f41'][Math.floor(i / 3) % 3]);
        outB.b(16 * s, 5.1, z, 8.45, 0.2, 7.41, 'faf1dc');
        outB.b(11.95 * s, 3.3, z, 0.14, 1.7, 5.9, '304350');
        outB.b(11.98 * s, 0.86, z, 0.06, 1.65, 2.8, '162837');
        outB.b(11.63 * s, 1.91, z, 0.98, 0.12, 3.79, '13776e');
      } else if (i % 2 === 0) {
        outB.b(s * 12, 2.1, z, 0.26, 6.5, 0.26, '875b37', 'pipe');
        for (let k = 0; k < 6; k++) {
          outB.b(s * 12 + 1.3 * Math.cos(k), 5.25, z + 1.3 * Math.sin(k), 3.9, 0.54, 1.11, k % 2 ? '438343' : '739f43', 'orb', [0, -k * 57, 12]);
        }
      } else {
        outB.b(s * 11.29, 0.23, z, 0.24, 3.13, 0.24, '835737', 'pipe');
        outB.b(s * 11.29, 2.62, z, 3, 3.6, 3, '388354', 'orb');
        outB.b(s * 11.72, 3.58, z, 2.97, 2.67, 2.85, '69aa4f', 'orb');
      }
    }
  }
  outB.flush();

  // Distant Nilgiri hills & clouds
  const hillB = new Batcher(hills);
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI * 2) / 36;
    hillB.b(91 * Math.cos(a), -7, 91 * Math.sin(a), 53, 30 + Math.sin(i * 7.47) * 12, 43, ['64928a', '719e90', '83aca0'][i % 3], 'orb');
  }
  for (let i = 0; i < 22; i++) {
    hillB.b(75 * Math.cos(i * 2.8), 23 + 7 * Math.sin(i * 7), 75 * Math.sin(i * 2.8), 29, 3, 14, 'e2eef1', 'orb');
  }
  hillB.flush();

  const addLandmark = (name, at, reach, repeat = 0) => {
    const grp = new THREE.Group();
    grp.visible = false;
    scenery.add(grp);
    landmarks.push({ name, grp, at, reach, repeat });
    return grp;
  };

  // Helper to add parked coaches
  const addParkedBus = (b, x, z, paint, turnDeg) => {
    const a = deg2rad(turnDeg);
    const cos = Math.cos(a), sin = Math.sin(a);
    const pt = (lx, ly, lz) => [x + lx * cos + lz * sin, -1.09 + ly, z - lx * sin + lz * cos];
    b.b(...pt(0, 1.46, 0), 2.82, 2.22, 10.6, paint, 'box', [0, turnDeg, 0]);
    b.b(...pt(0, 2.29, 0), 2.88, 1.1, 10.69, '233847', 'box', [0, turnDeg, 0]);
    b.b(...pt(0, 3, 0), 2.96, 0.32, 10.8, 'f5e6be', 'box', [0, turnDeg, 0]);
    b.b(...pt(0, 1.37, 0), 2.88, 0.17, 10.65, 'f9c74c', 'box', [0, turnDeg, 0]);
    for (const s of [-1, 1]) {
      for (const k of [-3.56, 3.56]) {
        b.b(...pt(s * 1.39, 0.58, k), 1.15, 0.26, 1.15, '17212d', 'pipe', [0, turnDeg, 90]);
      }
    }
  };

  // Mettupalayam Terminal (with uploaded stand.obj!)
  const mtp = addLandmark('Mettupalayam', 0, 135);
  if (standObj) mtp.add(standObj);
  const mtpB = new Batcher(mtp);
  for (let j = 0; j < 4; j++) addParkedBus(mtpB, -10 - j * 6, 16, ['13976a', 'c54b32', '1887a4', 'eb9e31'][j], 14);
  mtpB.b(0, -1.39, 0, 190, 0.24, 180, '788756');
  mtpB.placard('METTUPALAYAM  •  BUS STAND', -14.39, 5.79, -6.26, 0, 16, '#174655', 1.34);
  mtpB.placard('01  GANDHIPURAM', -5.05, 1.25, -1.2, Math.PI / 2, 6, '#163349', 0.88);
  mtpB.b(-5.05, 0.03, -1.2, 0.11, 2.2, 0.11, 'c3c9be');
  for (let j = 0; j < 12; j++) {
    mtpB.b(-108 + j * 6, 0, -71 - 8 * Math.sin(j), 37, 24 + Math.sin(j * 2) * 11, 38, '6b8595', 'orb');
  }
  mtpB.flush();

  // Gandhipuram Terminal
  const ghp = addLandmark('Gandhipuram', POINTS[LAST], 135);
  const ghpB = new Batcher(ghp);
  ghpB.b(6, -1.106, 0, 75, 0.06, 110, '8e8e85');
  for (const s of [-1, 1]) {
    const x = 6 + s * 27;
    ghpB.b(x, -0.942, 0, 7, 0.32, 82, 'd2c4a9');
    ghpB.b(x, 3.25, 0, 8, 0.47, 82, '398481');
    ghpB.b(x + s * 2, 1, 0, 1, 4, 82, 'cec6af');
    for (let i = 0; i < 10; i++) {
      const z = -36 + i * 8;
      ghpB.b(x - s * 3.4, 1.21, z, 0.47, 4.21, 0.49, 'fff3d9');
      ghpB.b(x - s * 3.4, -0.32, z, 0.58, 0.89, 0.58, 'e89b32');
      ghpB.placard(`${String(i + 1).padStart(2, '0')} ${SHOPS[(i + 1) % 8]}`, x - s * 3.95, 2.59, z, -s * Math.PI / 2, 6.9, PAINT[i % 8], 0.8);
      addParkedBus(ghpB, x - s * 10.3, z, ['177d61', 'e7b549', '237c69', 'b44738', '408898'][i % 5], -s * 63);
    }
  }
  for (const z of [-24, 24]) {
    for (const x of [-3.7, 16.6]) ghpB.b(x, 2.9, z, 0.56, 8, 0.56, 'e8d6af');
    ghpB.b(6.45, 6.64, z, 21, 0.76, 0.95, '398481');
    ghpB.placard('GANDHIPURAM  /  COIMBATORE', 6.45, 6.54, z + 0.58, 0, 18, '#126554', 1.98);
    ghpB.placard('GANDHIPURAM  /  COIMBATORE', 6.45, 6.54, z - 0.58, Math.PI, 18, '#126554', 1.98);
  }
  for (let tier = 0; tier < 2; tier++) {
    const z = -79 + tier * 26;
    const y = 6.5 + tier * 5;
    const ang = tier === 0 ? 0 : -22;
    ghpB.b(5, y, z, 125, 1.32, 9, '9a9d98', 'box', [0, ang, 0]);
  }
  ghpB.placard('GANDHIPURAM  •  CITY BUS STAND', 4, 6.4, -74, 0, 20, '#24659c', 2);
  ghpB.flush();

  // Intermediate stop shelters
  for (let i = 0; i < LAST - 1; i++) {
    const sh = addLandmark(STOPS[i + 1], POINTS[i + 1], 85);
    const b = new Batcher(sh);
    for (const z of [-5, 0, 5]) b.b(-3.4, 0.5, z, 0.14, 3.3, 0.14, '395773');
    b.b(-4.4, 2.2, 0, 3.4, 0.19, 11, '4687a5');
    b.b(-5, 0.4, 0, 0.23, 3, 10.3, 'd6d1b9');
    b.b(-4.33, -0.48, 1, 0.9, 0.23, 5.3, '657880');
    for (const z of [-4, 4]) b.placard(STOPS[i + 1].toUpperCase(), -4, 2.92, z, 0, 6.4, '#125949', 1.05);
    b.flush();
  }

  // River Bridge
  const rb = addLandmark('River bridge', 1550, 195, 3850);
  const rbB = new Batcher(rb);
  rbB.b(6, -1.32, 0, 19, 0.36, 122, '515d68');
  for (const bank of [-1, 1]) rbB.b(6, -2.89, bank * 222, 210, 3.46, 330, '82a866');
  for (const s of [-1, 1]) {
    const x = 6.54 + s * 9.2;
    for (let i = 0; i < 30; i++) {
      const z = -58 + 4 * i;
      rbB.b(x, -0.5, z, 0.42, 1.33, 0.43, 'ede3bf');
      rbB.b(x, -0.87, z, 0.47, 0.4, 4, i % 2 ? '141c28' : 'efba30');
      if (i % 4 === 0) {
        rbB.b(x, 2.3, z, 0.16, 6.5, 0.16, '374c59');
        rbB.b(x, 5.54, z, 1.8, 0.21, 0.3, 'fffad6');
      }
    }
  }
  rbB.placard('RIVER BRIDGE', -4.7, 1.8, -54, 0, 5.45, '#285998', 1.1);
  rbB.flush();
  const riverMesh = new THREE.Mesh(new THREE.PlaneGeometry(230, 114), waterMaterial);
  riverMesh.rotation.x = -Math.PI / 2;
  riverMesh.position.set(6, -4.41, 0);
  rb.add(riverMesh);

  // Market street
  const mk = addLandmark('Market street', 570, 157, 1370);
  const mkB = new Batcher(mk);
  for (const s of [-1, 1]) {
    const x = 6.54 + s * 12;
    for (let j = 0; j < 8; j++) {
      const z = -35 + j * 10;
      const idx = (j + 3 * s + 8) % 8;
      mkB.b(x + s * 2, 2.8, z, 6, 8, 9.9, j % 2 ? 'deb991' : 'c9c9bd');
      mkB.b(x - s * 1.13, 0.69, z, 0.38, 3.25, 9.52, '314c56');
      mkB.placard(SHOPS[idx], x - s * 1.4, 3.1, z, -s * Math.PI / 2, 9.61, PAINT[idx], 1.34);
    }
  }
  mkB.flush();

  // GN Mills flyover
  const gn = addLandmark('GN Mills flyover', 18950, 255);
  const gnB = new Batcher(gn);
  gnB.b(6.54, 6.35, 0, 10, 0.93, 322, 'a8a59e');
  for (const s of [-1, 1]) gnB.b(6.54 + s * 4.76, 7.04, 0, 0.46, 1, 322, 'd6d2ba');
  for (let i = 0; i < 16; i++) {
    const z = -150 + 20 * i;
    gnB.b(6.54, 2.23, z, 0.83, 7, 1.9, 'aaa79b');
    gnB.b(6.54, -0.58, z, 0.89, 1.06, 2.1, 'edbc49');
  }
  for (const z of [-120, 0, 120]) gnB.placard('GN MILLS  •  GANDHIPURAM', 3.21, 5.42, z + 1.12, 0, 6.98, '#196646', 1.32);
  gnB.flush();

  // Rain particle groups
  for (let k = 0; k < 2; k++) {
    const grp = new THREE.Group();
    const rb2 = new Batcher(grp);
    for (let j = 0; j < 420; j++) {
      const x = (Math.random() - 0.5) * 20;
      const z = Math.random() * 34 - 19;
      if (Math.abs(x - 0.24) < 1.8 && z > -1.8 && z < 10.5) continue;
      rb2.b(x, Math.random() * 15, z, 0.015, 0.34, 0.015, 'bbddeb', 'box', [0, 0, 9]);
    }
    rb2.flush();
    grp.visible = false;
    scene.add(grp);
    rainNodes.push(grp);
  }

  // Stop Approach Board
  const sbB = new Batcher(stopBoard);
  sbB.b(0, 0, 0, 0.1, 2.4, 0.1, '162837');
  sbB.b(0, 1.57, 0, 3.44, 0.85, 0.12, '13776e');
  sbB.flush();
  stopBoardText = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.72),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('Karamadai', '#13776e', '#fff8e7', 512, 112) })
  );
  stopBoardText.position.set(0, 1.57, 0.07);
  stopBoard.add(stopBoardText);
}

function addHump(b, center, z, width) {
  const FLOOR = -1.125;
  const step = 3.6 / 12;
  const stripe = width / 16;
  for (let i = 0; i < 12; i++) {
    const a = -1.8 + i * step;
    const bb = a + step;
    const y1 = 0.056 * (1 + Math.cos((a * Math.PI * 2) / 3.6));
    const y2 = 0.056 * (1 + Math.cos((bb * Math.PI * 2) / 3.6));
    const tilt = -((Math.atan2(y2 - y1, step) * 180) / Math.PI);
    for (let j = 0; j < 16; j++) {
      b.b(center + (j - 7.5) * stripe, FLOOR - 0.013 + (y1 + y2) * 0.5, z + a + step * 0.5, stripe + 0.001, 0.064, step + 0.006, j % 2 ? 'ffc229' : '202833', 'box', [tilt, 0, 0]);
    }
  }
  for (const s of [-1, 1]) {
    for (let n = 0; n < 3; n++) b.b(center, FLOOR + 0.033, z + s * (3.6 + n * 0.84), width, 0.012, 0.2, 'fcf8df');
  }
}

function buildPatrolAndTraffic() {
  const FLOOR = -1.125;
  // Service speed breaker
  const hb = new Batcher(serviceHump);
  addHump(hb, 0, 0, 18.6);
  for (const s of [-1, 1]) {
    const x = s * 10.15;
    hb.b(x, FLOOR + 1.28, 8, 0.085, 2.56, 0.085, 'fcf8df');
    hb.b(x, FLOOR + 2.48, 8, 1.12, 1.12, 0.09, 'ffc229', 'box', [0, 0, 45]);
    hb.placard('15 km/h', x, FLOOR + 1.36, 8, 0, 1.88, '#173040', 0.56);
  }
  hb.flush();

  // Police check post
  const stB = new Batcher(station);
  for (let i = 0; i < 2; i++) stB.b(0, FLOOR + 0.032, 5 + i * 0.49, 8.65, 0.025, 0.29, 'fcf8df');
  for (const x of [-5.75, 5.72]) {
    for (const s of [-1, 1]) {
      stB.b(x + s * 0.91, FLOOR + 0.59, 1.35, 0.091, 1.2, 0.09, 'ffc229');
      stB.b(x + s * 0.91, FLOOR + 0.09, 1.35, 0.19, 0.16, 0.8, '202833');
    }
    stB.b(x, FLOOR + 1.15, 1.35, 2.15, 0.13, 0.14, 'ffc229');
    stB.placard('POLICE', x, FLOOR + 0.86, 1.35, 0, 1.94, '#d62e39', 0.43);
    for (let i = 0; i < 5; i++) {
      const u = Math.sign(x) * (4.8 + 0.045 * i);
      const z = 4 + i * 3;
      stB.b(u, FLOOR + 0.055, z, 0.48, 0.1, 0.48, '202833');
      stB.b(u, FLOOR + 0.35, z, 0.28, 0.52, 0.28, 'ed6125', 'pipe');
    }
  }
  stB.b(-4.52, FLOOR + 0.75, 0, 0.42, 1.5, 0.42, '254663');
  stB.b(4.52, FLOOR + 0.75, 0, 0.37, 1.5, 0.37, '254663');
  stB.placard('STOP', 4.56, FLOOR + 2.11, 0, 0, 1.22, '#d62e39', 0.68);
  const bx = -6.46;
  stB.b(bx, FLOOR + 1.39, -2, 2.76, 2.78, 3.2, 'e1dfd1');
  stB.b(bx, FLOOR + 1.86, -2, 2.81, 1.15, 3.25, '263e53');
  stB.b(bx, FLOOR + 2.9, -2, 3.36, 0.22, 3.8, '153d64');
  stB.b(bx, FLOOR + 0.81, -2, 2.84, 0.24, 3.26, 'd62e39');
  stB.placard('POLICE  •  CHECK POST', bx, FLOOR + 3.34, -0.14, 0, 4.64, '#144372', 0.77);
  stB.placard('STOP / INSPECTION', -4.96, FLOOR + 2.35, 24, 0, 4.15, '#d62e39', 0.72);
  // Officer
  const px = -4.35, pz = 3.5;
  for (const s of [-1, 1]) stB.b(px + s * 0.108, FLOOR + 0.45, pz, 0.162, 0.81, 0.185, 'c79c6b');
  stB.b(px, FLOOR + 1.08, pz, 0.456, 0.592, 0.289, 'c79c6b');
  stB.b(px, FLOOR + 1.55, pz, 0.307, 0.367, 0.321, '995231', 'orb');
  stB.b(px, FLOOR + 1.708, pz, 0.354, 0.139, 0.366, 'c79c6b', 'pipe');
  stB.flush();

  officerArm.position.set(px + 0.245, FLOOR + 1.297, pz);
  const oab = new Batcher(officerArm);
  oab.b(0.17, 0, 0, 0.357, 0.147, 0.166, 'c79c6b');
  oab.b(0.508, 0.153, 0, 0.065, 0.44, 0.072, 'ff9400');
  oab.flush();
  station.add(officerArm);

  gateArm.position.set(-4.5, FLOOR + 1.34, 0);
  const gab = new Batcher(gateArm);
  for (let i = 0; i < 18; i++) gab.b(0.25 + i * 0.5, 0, 0, 0.5, 0.19, 0.139, i % 2 ? 'd62e39' : 'fcf8df');
  gab.flush();
  station.add(gateArm);

  const bcn = new Batcher(beaconLights);
  for (const sx of [-4.5, 4.5]) bcn.b(sx, FLOOR + 1.69, 0, 0.28, 0.28, 0.28, 'ff9400', 'orb');
  bcn.flush();
  station.add(beaconLights);

  const goB = new Batcher(goLights);
  for (const sx of [-4.5, 4.5]) goB.b(sx, FLOOR + 1.69, 0, 0.28, 0.28, 0.28, '27ed88', 'orb');
  goB.flush();
  station.add(goLights);

  // 16 Traffic Cars
  for (let n = 0; n < 16; n++) {
    const car = new THREE.Group();
    const cb = new Batcher(car);
    const kind = (n % 4 + Math.floor(n / 4)) % 3;
    const paint = ['e65934', 'e9eaeb', 'f1ae19', '2884a6', 'b0c68a'][n % 5];
    const h = [0.55, 1.04, 0.87][kind];
    cb.b(0, 0.56, 0, 1.87, 0.65, 4.37, paint);
    cb.b(0, 1.03, 0.18, 1.74, h, 2.69, '204151');
    cb.b(0, 1.03 + h * 0.5, 0.18, 1.79, 0.082, 2.77, paint);
    if (kind === 1) cb.b(0, 1.31, 0.86, 1.9, 1.59, 2.48, 'cf8756');
    for (const j of [-1, 1]) {
      for (const z of [-1.47, 1.47]) {
        cb.b(j * 0.89, 0.322, z, 0.656, 0.221, 0.656, '162837', 'pipe', [0, 0, 90]);
      }
      cb.b(j * 0.66, 0.63, -2.2, 0.4, 0.16, 0.062, 'fffad6');
      cb.b(j * 0.66, 0.63, 2.2, 0.4, 0.18, 0.062, 'ff2923');
    }
    cb.flush();
    car.visible = false;
    scene.add(car);
    autos.push(car);
  }

  // Signal Junction
  const jb = new Batcher(junction);
  jb.b(-2.5, 2.86, -1, 0.16, 5.72, 0.16, '162837');
  jb.b(1.87, 5.67, -1, 8.87, 0.14, 0.14, '162837');
  jb.b(2.1, 0.023, 0, 8.32, 0.021, 0.33, 'fffad6');
  for (let i = 0; i < 14; i++) jb.b(-1.74 + i * 0.585, 0.025, -3, 0.29, 0.018, 3.25, 'fffad6');
  for (const x of [0, 4.2]) {
    jb.b(x, 4.79, -1, 0.82, 2.22, 0.28, '162837');
    for (let j = 0; j < 3; j++) {
      const m = new THREE.Mesh(geoOrb, new THREE.MeshBasicMaterial({ color: '#333645' }));
      m.scale.set(0.56, 0.56, 0.25);
      m.position.set(x, 4.12 + j * 0.67, -0.83);
      junction.add(m);
      signalBulbs.push(m);
    }
  }
  jb.flush();

  // Roadside hailing passenger
  const hsb = new Batcher(hailStranger);
  hsb.b(0, 1.1, 0, 0.46, 0.62, 0.28, 'e3af6c');
  hsb.b(0, 1.57, 0, 0.35, 0.42, 0.34, 'a96339', 'orb');
  hsb.b(0, 1.73, 0, 0.38, 0.22, 0.35, '162837', 'orb');
  hsb.b(-0.28, 1.58, 0, 0.15, 0.55, 0.15, 'e3af6c');
  hsb.b(0.28, 1.1, 0, 0.15, 0.55, 0.15, 'e3af6c');
  hsb.b(-0.12, 0.44, 0, 0.18, 0.82, 0.2, '244361');
  hsb.b(0.12, 0.44, 0, 0.18, 0.82, 0.2, '244361');
  hsb.flush();
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.42),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('PICK UP!', '#ffcb43', '#102735', 256, 72) })
  );
  tag.position.set(0, 2.35, 0);
  hailStranger.add(tag);
}

let townBuilt = false;
function buildFreeDriveTown() {
  if (townBuilt) return;
  townBuilt = true;
  const tb = new Batcher(town);
  tb.b(0, -1.31, 0, 610, 0.24, 610, '879f58');
  for (let i = -2; i <= 2; i++) {
    const road = i * 120;
    tb.b(road, -1.16, 0, 22, 0.08, 502, '555966');
    tb.b(0, -1.15, road, 502, 0.08, 22, '555966');
    for (let k = -30; k <= 30; k++) {
      if (Math.abs(k * 8 - Math.round(k / 15) * 120) < 13) continue;
      tb.b(road, -1.1, k * 8, 0.15, 0.012, 4, 'e4d591');
      tb.b(k * 8, -1.1, road, 4, 0.012, 0.15, 'e4d591');
    }
  }
  // Town speed breakers
  for (const x of [-240, -120, 0, 120, 240]) {
    for (const z of TOWN_HUMPS) addHump(tb, x, z, 20);
  }
  tb.flush();

  const addPalm = (b, x, z, h) => {
    b.b(x, h * 0.5 - 1, z, 0.24, h, 0.24, '72563c', 'pipe');
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      b.b(x + 1.15 * Math.cos(a), h - 1, z + 1.15 * Math.sin(a), 3.2, 0.36, 0.8, i % 2 ? '629837' : '317847', 'orb', [0, (-a * 180) / Math.PI, -8]);
    }
  };

  for (let i = -2; i < 2; i++) {
    for (let j = -2; j < 2; j++) {
      const blk = new THREE.Group();
      blk.position.set(i * 120 + 60, 0, j * 120 + 60);
      town.add(blk);
      townZones.push(blk);
      const bb = new Batcher(blk);
      if ((i === 0 && j === -1) || (i === -2 && j === 1)) {
        const lake = new THREE.Mesh(new THREE.PlaneGeometry(92, 92), waterMaterial);
        lake.rotation.x = -Math.PI / 2;
        lake.position.set(0, -1.08, 0);
        blk.add(lake);
        for (const s of [-1, 1]) {
          for (let k = 0; k < 18; k++) {
            bb.b(s * 48, -0.48, 5 * k - 42, 0.26, 1.26, 0.26, 'efe8d3');
            bb.b(s * 48, -0.12, 5 * k - 42, 0.18, 0.18, 5, '528883');
          }
          for (let k = 0; k < 8; k++) addPalm(bb, k * 10 - 35, s * 48, 6 + Math.sin(k));
        }
      } else if (i === -1 && j === 0) {
        bb.b(0, -1.18, 0, 96, 0.16, 96, '898684');
        bb.b(-14, 3.8, 4, 23, 0.44, 80, 'e6d7b6');
        for (let k = 0; k < 6; k++) bb.b(-14, 1.3, k * 12 - 27, 0.51, 5, 0.51, '2b5551');
        bb.placard('METTUPALAYAM', 0, 4, 6, Math.PI / 2, 18, '#12564e', 2);
      } else {
        for (let k = 0; k < 8; k++) {
          const x = -38 + (k % 4) * 25;
          const z = k < 4 ? -37 : 37;
          const h = 5 + (Math.abs(k * 13 + i * 7 + j) % 5) * 2;
          const s = Math.sign(z);
          bb.b(x, h * 0.5 - 1, z, 19, h, 15, ['f1d396', 'c2dad8', 'e2b397', 'ede5cb'][Math.abs(k + j) % 4]);
          bb.b(x, h - 1, z, 20, 0.38, 16, 'faf1dc');
          bb.b(x, 1.95, z + s * 8, 19, 0.23, 2.8, '48897b');
          addPalm(bb, x - 10, z + s * 7, 6 + Math.cos(k * 3));
          if (k === 2 || k === 6) {
            bb.placard(SHOPS[Math.abs(i + 2 * j + k) % 8], x, 2.6, z + s * 8, s > 0 ? 0 : Math.PI, 15, '#1b6568', 1.25);
          }
        }
      }
      bb.flush();
    }
  }

  // 2.1 km Express Road Extension
  for (let i = 0; i < 21; i++) {
    const sec = new THREE.Group();
    sec.position.set(0, 0, -301 - 100 * i);
    const eb = new Batcher(sec);
    eb.b(0, -1.16, 0, 22, 0.08, 100, '555966');
    eb.b(0, -1.52, 0, 250, 0.59, 100, '879f58');
    for (const s of [-1, 1]) {
      eb.b(s * 9.8, -1.1, 0, 0.16, 0.017, 100, 'e3e4df');
      eb.b(s * 10.53, -0.3, 0, 0.17, 0.23, 100, 'bbc2c7');
      for (let k = 0; k < 10; k++) {
        const z = -45 + 10 * k;
        eb.b(s * 4.9, -1.1, z, 0.12, 0.017, 4, 'e3e4df');
        eb.b(s * 10.55, -0.65, z, 0.19, 0.96, 0.18, '485766');
        eb.b(s * 10.55, -0.17, z, 0.21, 0.24, 0.21, 'ff9400');
        if (s === 1) eb.b(0, -1.1, z, 0.16, 0.014, 10, 'e4d591');
      }
      for (let n = 0; n < 3; n++) addPalm(eb, s * (15 + 3 * Math.sin(n + 3 * i)), n * 30 - 35, 5.7);
    }
    if (i === 0) {
      eb.placard('EXPRESS ROAD', 0, 5.8, 8, 0, 15, '#11593e', 1.85);
      for (const x of [-10, 10]) eb.b(x, 2.2, 8, 0.23, 7.1, 0.23, '737d85');
      eb.b(0, 5.8, 7.85, 20, 0.14, 0.14, '737d85');
    }
    if (i === 20) {
      eb.placard('END  /  RESET', 0, 2.2, 5, 0, 11, '#b33d30', 1.47);
      for (let j = 0; j < 18; j++) eb.b(j - 8.5, -0.35, 3, 1, 1.54, 0.42, j % 2 ? 'ffc229' : '232933');
    }
    eb.flush();
    town.add(sec);
    expressSections.push(sec);
  }
}

// Lightweight seated passenger visual sync
const riderMeshes = new Map();
function makePassengerMesh(id) {
  const grp = new THREE.Group();
  const shirt = CLOTH[id % CLOTH.length];
  const skin = ['#a35a34', '#cb8358', '#834628'][id % 3];
  const b = new Batcher(grp);
  b.b(0, 0.8, -0.05, 0.38, 0.58, 0.26, shirt, 'orb');
  b.b(0, 1.24, -0.09, 0.26, 0.33, 0.27, skin, 'orb');
  b.b(0, 1.35, -0.08, 0.28, 0.15, 0.28, id % 5 === 3 ? 'aaa79d' : '37303a', 'orb');
  b.b(-0.09, 0.53, -0.22, 0.14, 0.14, 0.36, '162837');
  b.b(0.09, 0.53, -0.22, 0.14, 0.14, 0.36, '162837');
  b.flush();
  return grp;
}

function syncPassengers(d) {
  const activeIds = new Set(d.riders.map((r) => r.id));
  for (const [id, m] of riderMeshes.entries()) {
    if (!activeIds.has(id)) {
      seatedGroup.remove(m);
      riderMeshes.delete(id);
    }
  }
  for (const p of d.riders) {
    let m = riderMeshes.get(p.id);
    if (!m) {
      m = makePassengerMesh(p.id);
      seatedGroup.add(m);
      riderMeshes.set(p.id, m);
    }
    const target = seatPos(p.seat);
    let t = 1;
    if (d.hail === 'boarding' && p.id === d.extraId) t = clamp((2.8 - d.pauseLeft) / 2.4, 0, 1);
    if (d.phase === 'boarding' && p.origin === d.stop) t = clamp((2.4 - d.clock - p.order * 0.021) / 1.45, 0, 1);
    if (d.phase === 'leaving' && p.dest === d.stop) t = clamp(d.clock / 1.5, 0, 1);
    if (t < 1) {
      const z = target.z < 5 ? 2.24 : 8.85;
      const path = [
        new THREE.Vector3(-1.65, 0.39, z),
        new THREE.Vector3(0, 0.39, z),
        new THREE.Vector3(0, 0.39, target.z),
        target
      ];
      const idx = Math.min(2, Math.floor(t * 3));
      const frac = t * 3 - idx;
      m.position.lerpVectors(path[idx], path[idx + 1], frac);
    } else {
      m.position.copy(target);
    }
  }
}

/* ==========================================================================
   GAME STATE, SETTINGS & UI CONTROLLER
   ========================================================================== */
const audio = new AudioEngine();
let d = new Duty();
let v = new Vehicle();
let road = new Traffic();

const state = {
  screen: 'loading',
  driving: true,
  back: false,
  roam: false,
  shift: 480,
  settingsBack: 'home',
  travel: 0,
  journey: 0,
  time: 0,
  toastTTL: 0,
  machine: false,
  focusRider: null,
  selectedDest: -1,
  change: 0,
  digital: false,
  scan: -1,
  receipt: 0,
  watching: false,
  player: { x: 0, y: 0.61 },
  facing: Math.PI,
  pitch: -0.18,
  vel: { x: 0, y: 0 },
  walk: 0,
  lookActive: false,
  lastLook: { x: 0, y: 0 },
  padActive: false,
  axis: { x: 0, y: 0 },
  options: {
    volume: 4, traffic: 3, weather: 0, sun: 0,
    mirrors: 0, shake: 1, limit: 3, graphics: 1, fps: 1
  },
  resume: null,
  trips: 0
};

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed.options) Object.assign(state.options, parsed.options);
    if (parsed.resume) state.resume = parsed.resume;
    if (parsed.trips) state.trips = parsed.trips;
  } catch {
    /* ignore storage errors */
  }
}

function writeSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      options: state.options,
      resume: state.resume,
      trips: state.trips
    }));
  } catch {
    /* ignore storage errors */
  }
}

function saveCheckpoint() {
  if (state.screen !== 'play' && state.screen !== 'pause') return;
  if (d.phase === 'complete' || road.mode !== '') return;
  state.resume = {
    driving: state.driving, back: state.back, roam: state.roam, shift: state.shift,
    stop: d.stop, minutes: d.minutes, cash: d.cash, upi: d.upi, mistakes: d.mistakes,
    missed: d.missed, xp: d.xp, pos: { ...v.pos }, heading: v.heading
  };
  writeSave();
  updateContinueBtn();
}

function updateContinueBtn() {
  const btn = document.getElementById('btn-continue');
  const sub = document.getElementById('continue-sub');
  if (state.resume) {
    btn.disabled = false;
    sub.textContent = state.resume.roam ? 'Free Drive saved' : `Stop ${state.resume.stop + 1}/10 • ${state.resume.driving ? 'Driver' : 'Conductor'}`;
  } else {
    btn.disabled = true;
    sub.textContent = 'No saved trip';
  }
}

function applySettings() {
  const opt = state.options;
  const muted = opt.volume === 0;
  audio.setVolume(opt.volume * 0.25, muted);
  document.getElementById('btn-mute').textContent = muted ? '🔇' : '🔊';
  v.speedCap = LIMITS[opt.limit];
  road.setDensity([0, 1, 2, 4][opt.traffic]);
  const scales = [0.62, 0.82, 1.0];
  renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * scales[opt.graphics], 2));
  camera.far = [100, 130, 165][opt.graphics];
  camera.updateProjectionMatrix();
  const mirrorOn = opt.mirrors === 1 && state.screen === 'play' && state.driving && road.mode === '';
  document.getElementById('mirror-left').classList.toggle('hidden', !mirrorOn);
  document.getElementById('mirror-right').classList.toggle('hidden', !mirrorOn);
}

function flash(msg) {
  if (!msg) return;
  const el = document.getElementById('hud-toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  state.toastTTL = 2.4;
}

function showOverlay(name) {
  state.screen = name;
  ['loading-screen', 'home-screen', 'route-screen', 'settings-screen', 'pause-screen', 'results-screen'].forEach((id) => {
    document.getElementById(id).classList.toggle('active', id === `${name}-screen`);
  });
  document.getElementById('hud').classList.toggle('hidden', name !== 'play');
  document.getElementById('machine-overlay').classList.toggle('active', name === 'play' && state.machine);
  if (name !== 'play') document.getElementById('encounter-overlay').classList.remove('active');
  applySettings();
}

function startTrip(opts = {}) {
  audio.unlock();
  if (opts.roam !== undefined) state.roam = opts.roam;
  if (opts.back !== undefined) state.back = opts.back;
  if (opts.driving !== undefined) state.driving = opts.driving;
  if (opts.shift !== undefined) state.shift = opts.shift;

  state.watching = false;
  state.machine = false;
  state.travel = 0;
  state.journey = 0;
  state.player = { x: 0, y: 0.61 };
  state.facing = Math.PI;
  state.pitch = -0.18;

  d = new Duty(state.shift, state.back, state.roam);
  road = new Traffic();
  v = new Vehicle();
  if (state.driving) {
    v.camera = 2;
    v.selectDrive(1);
    v.doors = !state.roam;
  } else {
    v.camera = 0;
  }
  v.head = state.shift >= 1110 || state.shift < 360;
  if (state.roam) buildFreeDriveTown();

  for (const [, m] of riderMeshes) seatedGroup.remove(m);
  riderMeshes.clear();

  document.getElementById('driver-hud').classList.toggle('hidden', !state.driving);
  document.getElementById('conductor-hud').classList.toggle('hidden', state.driving);
  document.getElementById('hud-mode-tag').textContent = state.roam ? 'FREE DRIVE' : (state.driving ? 'DRIVER' : 'CONDUCTOR');

  applySettings();
  showOverlay('play');
  audio.play('brake', 0.4);
  flash(state.roam ? 'Free Drive • W to move' : 'Boarding passengers…');
  saveCheckpoint();
}

function updateRouteUI() {
  const names = state.back ? [...STOPS].reverse() : STOPS;
  const tamils = state.back ? [...TAMIL].reverse() : TAMIL;
  document.getElementById('route-direction-text').textContent = `${names[0]} → ${names[LAST]}`;
  document.getElementById('route-direction-ta').textContent = `${tamils[0]} → ${tamils[LAST]}`;
  const strip = document.getElementById('route-stops-strip');
  strip.innerHTML = names.map((s) => `<span>${s}</span>`).join('');
  document.getElementById('load-hint').innerHTML =
    state.shift >= 1020 && state.shift < 1200
      ? '<strong>Peak</strong> evening load (44 seats)'
      : '<strong>Light</strong> passenger load';
}

function buildSettingsUI() {
  const list = document.getElementById('settings-list');
  list.innerHTML = HEADINGS.map((label, i) => `
    <div class="setting-row">
      <span>${label}</span>
      <div class="setting-ctrl">
        <button data-opt="${i}" data-dir="-1">−</button>
        <span class="setting-val" id="opt-val-${i}">${CHOICES[i][state.options[OPT_KEYS[i]]]}</span>
        <button data-opt="${i}" data-dir="1">+</button>
      </div>
    </div>
  `).join('');
  list.querySelectorAll('button[data-opt]').forEach((btn) => {
    btn.onclick = () => {
      const i = Number(btn.dataset.opt);
      const dir = Number(btn.dataset.dir);
      const k = OPT_KEYS[i];
      state.options[k] = fposmod(state.options[k] + dir, CHOICES[i].length);
      document.getElementById(`opt-val-${i}`).textContent = CHOICES[i][state.options[k]];
      applySettings();
      writeSave();
      audio.play('coin', 0.35);
    };
  });
}

/* ==========================================================================
   CONDUCTOR TICKET MACHINE
   ========================================================================== */
function nearestUnpaidRider() {
  let best = null;
  let minDist = 1.65;
  for (const p of d.riders) {
    if (p.done) continue;
    const gap = Math.abs(seatPos(p.seat).z - state.player.y);
    if (gap < minDist) {
      minDist = gap;
      best = p;
    }
  }
  return best;
}

function openTicketMachine(rider) {
  if (d.phase !== 'ready' && d.phase !== 'moving') {
    flash('Wait for boarding to finish');
    return;
  }
  if (!rider) {
    flash('Walk closer to a yellow ! passenger');
    return;
  }
  state.focusRider = rider;
  state.machine = true;
  state.digital = false;
  state.scan = -1;
  state.receipt = 0;
  state.selectedDest = -1;
  state.change = 0;
  v.held.clear();

  document.getElementById('tm-origin').textContent = `From: ${d.stops[rider.origin]}`;
  document.getElementById('tm-dialogue-ta').textContent = `${d.tamil[rider.dest]} ஒரு டிக்கெட் கொடுங்க.`;
  document.getElementById('tm-reply-ta').textContent = '';
  document.getElementById('tm-warning').textContent = '';
  document.getElementById('tm-receipt').classList.add('hidden');
  document.getElementById('btn-mode-cash').classList.add('active');
  document.getElementById('btn-mode-upi').classList.remove('active');
  document.getElementById('tm-cash-box').classList.remove('hidden');
  document.getElementById('tm-upi-box').classList.add('hidden');

  const grid = document.getElementById('tm-stop-grid');
  grid.innerHTML = '';
  for (let i = 1; i <= LAST; i++) {
    const btn = document.createElement('button');
    btn.className = 'stop-tile';
    btn.disabled = i <= rider.origin;
    const fare = d.fares[rider.origin][i];
    btn.innerHTML = `<span>${d.stops[i].split(' ')[0]}</span><small>₹${fare}</small>`;
    btn.onclick = () => {
      state.selectedDest = i;
      state.scan = -1;
      grid.querySelectorAll('.stop-tile').forEach((t) => t.classList.remove('selected'));
      btn.classList.add('selected');
      document.getElementById('tm-warning').textContent = '';
      updateTicketReadout();
    };
    grid.appendChild(btn);
  }
  updateTicketReadout();
  document.getElementById('machine-overlay').classList.add('active');
}

function updateTicketReadout() {
  const r = state.focusRider;
  if (!r) return;
  const fare = state.selectedDest >= 0 ? d.fares[r.origin][state.selectedDest] : 0;
  document.getElementById('tm-fare').textContent = `₹${fare}`;
  document.getElementById('tm-paid').textContent = `₹${r.paid}`;
  document.getElementById('tm-change').textContent = `₹${state.change}`;
}

function generateDemoQR() {
  const grid = document.getElementById('qr-grid');
  grid.innerHTML = '';
  for (let i = 0; i < 49; i++) {
    const cell = document.createElement('div');
    cell.className = 'qr-cell' + (Math.random() > 0.42 || i % 7 === 0 || i < 7 ? ' on' : '');
    grid.appendChild(cell);
  }
}

/* ==========================================================================
   MINIMAP RENDERER
   ========================================================================== */
const miniCanvas = document.getElementById('minimap');
const miniCtx = miniCanvas.getContext('2d');
function drawMinimap() {
  const w = miniCanvas.width, h = miniCanvas.height;
  miniCtx.clearRect(0, 0, w, h);
  miniCtx.fillStyle = 'rgba(16,39,53,0.92)';
  miniCtx.fillRect(0, 0, w, h);
  if (state.roam) {
    // Free Drive town street grid
    miniCtx.strokeStyle = '#5f7382';
    miniCtx.lineWidth = 4;
    const map = (val) => (val / 560) * w + w / 2;
    for (let i = -2; i <= 2; i++) {
      const p = map(i * 120);
      miniCtx.beginPath(); miniCtx.moveTo(p, map(-250)); miniCtx.lineTo(p, map(250)); miniCtx.stroke();
      miniCtx.beginPath(); miniCtx.moveTo(map(-250), p); miniCtx.lineTo(map(250), p); miniCtx.stroke();
    }
    // Express road
    miniCtx.strokeStyle = '#56ebba';
    miniCtx.beginPath(); miniCtx.moveTo(map(0), map(-240)); miniCtx.lineTo(map(0), map(-280)); miniCtx.stroke();
    // Police post
    miniCtx.fillStyle = '#ff6e59';
    miniCtx.fillRect(map(-6) - 3, map(-72) - 3, 6, 6);
    // Bus marker
    const bx = map(clamp(v.pos.x, -260, 260));
    const bz = map(clamp(v.pos.y, -280, 260));
    miniCtx.save();
    miniCtx.translate(bx, bz);
    miniCtx.rotate(v.heading);
    miniCtx.fillStyle = '#ffbf4b';
    miniCtx.beginPath();
    miniCtx.moveTo(0, -7); miniCtx.lineTo(5, 6); miniCtx.lineTo(-5, 6); miniCtx.closePath();
    miniCtx.fill();
    miniCtx.restore();
  } else {
    // Duty leg progress bar
    const len = d.lengthM();
    const loc = d.phase === 'moving' ? clamp(len - (state.driving ? v.distance : d.clock * 13.5), 0, len) : 0;
    const frac = clamp(loc / Math.max(1, len), 0, 1);
    miniCtx.strokeStyle = '#385869';
    miniCtx.lineWidth = 6;
    miniCtx.beginPath(); miniCtx.moveTo(w / 2, h - 18); miniCtx.lineTo(w / 2, 22); miniCtx.stroke();
    miniCtx.strokeStyle = '#56ebba';
    miniCtx.beginPath(); miniCtx.moveTo(w / 2, h - 18); miniCtx.lineTo(w / 2, h - 18 - frac * (h - 40)); miniCtx.stroke();
    // Humps
    for (const hz of [80, len - 125]) {
      const y = h - 18 - clamp(hz / len, 0, 1) * (h - 40);
      miniCtx.fillStyle = '#ffbf4b';
      miniCtx.fillRect(w / 2 - 8, y - 2, 16, 4);
    }
    if (d.stop % 3 === 0) {
      const y = h - 18 - clamp(355 / len, 0, 1) * (h - 40);
      miniCtx.fillStyle = v.cleared() ? '#27ed88' : '#ff4e3a';
      miniCtx.beginPath(); miniCtx.arc(w / 2, y, 5, 0, Math.PI * 2); miniCtx.fill();
    }
    const by = h - 18 - frac * (h - 40);
    miniCtx.fillStyle = '#fff8e7';
    miniCtx.beginPath(); miniCtx.arc(w / 2, by, 6, 0, Math.PI * 2); miniCtx.fill();
    miniCtx.fillStyle = '#b4d2d9';
    miniCtx.font = '700 10px "Noto Sans", sans-serif';
    miniCtx.textAlign = 'center';
    miniCtx.fillText(`LEG ${d.stop + 1}/9`, w / 2, 13);
  }
}

/* ==========================================================================
   ENCOUNTER UI & RESULTS
   ========================================================================== */
function updateEncounterUI() {
  const ov = document.getElementById('encounter-overlay');
  if (state.screen !== 'play' || road.mode === '') {
    ov.classList.remove('active');
    return;
  }
  ov.classList.add('active');
  const title = document.getElementById('enc-title');
  const desc = document.getElementById('enc-desc');
  const bars = document.getElementById('enc-bars');
  const actions = document.getElementById('enc-actions');
  bars.classList.add('hidden');
  actions.innerHTML = '';

  if (road.mode === 'impact') {
    title.textContent = road.outcome;
    desc.textContent = 'Another vehicle stopped beside the bus.';
    actions.innerHTML = `
      <button class="btn btn-secondary" data-enc="resume_bus">Back to Driving</button>
      <button class="btn btn-accent" data-enc="get_out">Step Outside</button>
    `;
  } else if (road.mode === 'walk') {
    title.textContent = 'Stepping Out…';
    desc.textContent = 'Walking over to inspect the bumper.';
  } else if (road.mode === 'talk') {
    title.textContent = 'Driver Confrontation';
    desc.textContent = '"Watch your lane, boss!"';
    actions.innerHTML = `
      <button class="btn btn-primary" data-enc="resume_bus">Apologize &amp; Go</button>
      <button class="btn btn-accent" data-enc="fight">Argue / Fight</button>
    `;
  } else if (road.mode === 'fight') {
    title.textContent = 'Roadside Scuffle';
    desc.textContent = road.cycle < 1.24 ? 'Opening! Tap Strike!' : 'He is swinging! Tap Block!';
    bars.classList.remove('hidden');
    document.getElementById('hp-you').style.width = `${(road.hp / 3) * 100}%`;
    document.getElementById('hp-enemy').style.width = `${(road.enemy / 3) * 100}%`;
    actions.innerHTML = `
      <button class="btn btn-secondary" data-enc="block">Block</button>
      <button class="btn btn-accent" data-enc="strike">Strike!</button>
    `;
  } else if (road.mode === 'end') {
    title.textContent = road.outcome;
    desc.textContent = 'Time to get back on schedule.';
    actions.innerHTML = `<button class="btn btn-primary" data-enc="resume_bus">Return to Bus</button>`;
  }

  actions.querySelectorAll('button[data-enc]').forEach((b) => {
    b.onclick = () => road.action(b.dataset.enc);
  });
}

function showResults() {
  state.trips++;
  state.resume = null;
  writeSave();
  updateContinueBtn();
  audio.play('finish', 0.65);
  const stars = d.rating();
  document.getElementById('res-stars').textContent = '★'.repeat(stars) + '☆'.repeat(5 - stars);
  document.getElementById('res-title').textContent = `${d.stops[0]} → ${d.stops[LAST]}`;
  document.getElementById('res-grid').innerHTML = `
    <div class="res-cell"><small>SALARY</small><strong>₹${d.salary()}</strong></div>
    <div class="res-cell"><small>CASH</small><strong>₹${d.cash}</strong></div>
    <div class="res-cell"><small>UPI</small><strong>₹${d.upi}</strong></div>
    <div class="res-cell"><small>FINES</small><strong>₹${d.fines()}</strong></div>
    <div class="res-cell"><small>ACCURACY</small><strong>${d.accuracy()}%</strong></div>
    <div class="res-cell"><small>HARD BUMPS</small><strong>${v.rough}</strong></div>
  `;
  showOverlay('results');
}

/* ==========================================================================
   3D SCENE SYNC & UPDATE
   ========================================================================== */
function updateWorld3D(dt) {
  waterUniforms.uTime.value = state.time;

  // Sky / time-of-day
  let daylight = smoothstep(310, 395, d.minutes) * (1 - smoothstep(1060, 1160, d.minutes));
  const skyOverride = [-1, 1, 0.5, 0][state.options.sun];
  if (skyOverride >= 0) daylight = skyOverride;
  if (state.screen === 'home' || state.screen === 'route' || state.screen === 'settings') daylight = 0.85;
  const dusk = Math.sin(daylight * Math.PI);
  const skyCol = new THREE.Color('#101632')
    .lerp(new THREE.Color('#92d4f0'), daylight)
    .lerp(new THREE.Color('#ed9369'), dusk * 0.72);
  const weather = state.options.weather;
  if (weather > 0) skyCol.lerp(new THREE.Color('#788b98'), 0.48);
  scene.background = skyCol;
  scene.fog.color.copy(skyCol);
  scene.fog.density = [0, 0.0045, 0.011, 0.032][weather];
  ambient.intensity = 0.24 + 0.52 * daylight;
  sun.intensity = (daylight * 1.15) * (weather > 0 ? 0.55 : 1);
  sun.color.set('#fff5d3').lerp(new THREE.Color('#ff955a'), dusk);

  // Rain
  for (let i = 0; i < 2; i++) {
    rainNodes[i].visible = weather === 2 && state.screen === 'play';
    if (rainNodes[i].visible) rainNodes[i].position.y = -fposmod(state.time * 11 + i * 7.5, 15);
  }

  // Coach suspension, doors, wheels, lights
  const isHome = state.screen !== 'play';
  const opened = isHome ? true : (state.driving ? v.doors : (d.phase !== 'moving' || d.hail === 'boarding'));
  for (const door of doors) {
    const base = door.userData.closed;
    if (base) {
      const target = base.clone().add(opened ? new THREE.Vector3(-0.1, 0, 0.96) : new THREE.Vector3());
      door.position.lerp(target, Math.min(1, dt * 6));
    }
  }
  const pivot = new THREE.Vector3(0.24, 0.18, 3.57);
  const qRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(v.dip, 0, v.roll, 'XYZ'));
  coachFrame.quaternion.copy(qRot);
  coachFrame.position.copy(pivot).sub(pivot.clone().applyQuaternion(qRot)).add(new THREE.Vector3(0, v.lift, 0));

  for (let i = 0; i < wheels.length; i++) {
    const w = wheels[i];
    if (!w) continue;
    w.position.y = wheelHubs[i].y + (i < 2 ? v.front : v.rear);
    let st = 0;
    if (i < 2) {
      st = -v.angle;
      if (Math.abs(v.angle) > 0.01) {
        const radius = WHEELBASE / Math.tan(Math.abs(v.angle));
        st = -Math.sign(v.angle) * Math.atan2(WHEELBASE, radius - Math.sign(v.angle) * (i === 0 ? -1.32 : 1.32));
      }
    }
    w.rotation.set(-state.travel / 0.54, st, 0, 'YXZ');
  }

  steeringWheelPivot.rotation.z = -v.steer * 1.45;
  gearLever.rotation.x = v.directionMode < 0 ? 0.25 : v.gear > 0 ? -0.18 : 0;
  brakeLights.visible = v.brakeLamp;
  reverseLights.visible = v.directionMode < 0;
  const lightOn = v.head || (!state.driving && daylight < 0.55);
  for (const s of headSpots) s.visible = lightOn;
  for (let i = 0; i < 2; i++) {
    blinkGroups[i].visible = v.indicator === i * 2 - 1 && fposmod(state.time, 1) < 0.5;
    wiperArms[i].rotation.z = -1.42 + (v.wipe ? 0.83 + 0.83 * Math.sin(5.3 * state.time) : 0);
  }
  const colorful = v.rgb || (!state.driving && daylight < 0.65);
  for (let i = 0; i < rgbRings.length; i++) {
    rgbRings[i].visible = colorful;
    if (colorful) rgbRings[i].material.color.setHSL(fposmod(state.time * 0.14 + i * 0.2, 1), 0.92, 0.55);
  }
  domeLight.intensity = 0.26 + (1 - daylight) * 1.25;
  if (colorful) domeLight.color.setHSL(fposmod(state.time * 0.14, 1), 0.6, 0.6);
  else domeLight.color.set('#ffedcd');

  // Home screen showcase: Mettupalayam terminal behind NSR coach
  if (isHome) {
    town.visible = false;
    scenery.visible = true;
    outskirts.visible = false;
    banks.visible = true;
    serviceHump.visible = false;
    station.visible = false;
    junction.visible = false;
    for (const car of autos) car.visible = false;
    for (const lm of landmarks) {
      lm.grp.visible = lm.name === 'Mettupalayam';
      lm.grp.position.set(0, 0, 0);
    }
    const orbit = Math.sin(state.time * 0.18) * 2.8;
    camera.position.set(9.5 + orbit, 3.2, -9.8);
    camera.lookAt(-1.5, 1.1, 3.2);
    return;
  }

  // World mode: Free Drive town vs Scheduled Corridor
  town.visible = state.roam;
  scenery.visible = !state.roam;
  scenery.position.set(6.54 - v.offset, 0, fposmod(state.travel, 36) - 18);

  let zone = '';
  let bridge = false;
  if (state.roam) {
    buildFreeDriveTown();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), v.heading);
    town.quaternion.copy(q);
    const local = new THREE.Vector3(v.pos.x, 0, v.pos.y).applyQuaternion(q);
    town.position.set(0.24 - local.x, 0, 4.33 - local.z);
    for (const sec of expressSections) sec.visible = Math.abs(v.pos.y - sec.position.z) < 220;
    for (const blk of townZones) {
      const dx = blk.position.x - v.pos.x;
      const dz = blk.position.z - v.pos.y;
      blk.visible = dx * dx + dz * dz < 48400;
    }
    junction.visible = false;
    for (const car of autos) car.visible = false;
    stopBoard.visible = false;
    hailStranger.visible = false;
  } else {
    const loc = d.phase === 'moving'
      ? d.at(d.stop + 1) - (d.returning ? -1 : 1) * (state.driving ? v.distance : d.clock * 13.5)
      : d.at(d.stop);
    let clear = false;
    for (const lm of landmarks) {
      let diff = (loc - lm.at) * (d.returning ? -1 : 1);
      if (lm.repeat > 0) diff = fposmod(diff + lm.repeat / 2, lm.repeat) - lm.repeat / 2;
      lm.grp.visible = Math.abs(diff) < lm.reach;
      if (lm.name === 'Market street' && (bridge || Math.abs(loc - POINTS[LAST]) < 180)) lm.grp.visible = false;
      if (lm.grp.visible) {
        lm.grp.position.set(-v.offset, 0, diff);
        if (lm.repeat > 0 || lm.at === 0 || lm.at === POINTS[LAST]) clear = true;
        if (lm.name === 'River bridge') bridge = true;
        if (Math.abs(diff) < 65) zone = lm.name;
      }
    }
    outskirts.visible = !clear;
    banks.visible = !bridge;

    // Traffic cars
    for (let i = 0; i < autos.length; i++) {
      const a = road.cars[i];
      const m = autos[i];
      m.visible = Math.abs(a.gap) < 110 && road.enabled(i);
      if (!m.visible) continue;
      m.position.set(0.24 + a.lane * road.LANE - v.offset, -1.12, -1.8 - a.gap);
      m.rotation.y = a.lane > 1 ? Math.PI : 0;
      m.rotation.x = a.slow ? -0.028 : 0;
    }

    // Signal junction
    junction.visible = d.phase === 'moving' && road.line < 111;
    if (junction.visible) {
      junction.position.set(0.24 - v.offset, -1.12, -1.8 - road.line);
      const colors = ['#3fff87', '#ffc531', '#ff3024'];
      for (let i = 0; i < signalBulbs.length; i++) {
        signalBulbs[i].material.color.set(i % 3 === road.light ? colors[road.light] : '#333645');
      }
    }

    // Stop approach board
    stopBoard.visible = state.driving && d.phase === 'moving' && v.distance < 52;
    if (stopBoard.visible) {
      stopBoard.position.set(-3.74 - v.offset, 0, -2 - v.distance);
      const nextStop = d.stops[Math.min(LAST, d.stop + 1)];
      if (stopBoardText.userData.label !== nextStop) {
        stopBoardText.userData.label = nextStop;
        stopBoardText.material.map = makeSignTexture(nextStop, '#13776e', '#fff8e7', 512, 112);
        stopBoardText.material.needsUpdate = true;
      }
    }

    // Waving roadside pickup rider
    hailStranger.visible = d.phase === 'moving' && (d.hail === 'waiting' || d.hail === 'slowing') && d.gap < 102;
    if (hailStranger.visible) hailStranger.position.set(-3.36, -1.1, -d.gap);
  }
  document.getElementById('hud-zone').textContent = zone ? `• ${zone}` : '';

  // Service speed breaker & police inspection gate
  serviceHump.visible = !state.roam && d.phase === 'moving' && Math.abs(v.bumpGap) < 115;
  if (serviceHump.visible) serviceHump.position.set(6.54 - v.offset, 0, -1.8 - v.bumpGap);
  station.visible = (state.roam && (v.pos.x ** 2 + (v.pos.y + 72) ** 2) < 14000) ||
    (!state.roam && d.phase === 'moving' && Math.abs(v.gateGap) < 116);
  if (station.visible) {
    if (state.roam) {
      station.position.copy(town.position).add(new THREE.Vector3(-5.45, 0, -72).applyQuaternion(town.quaternion));
      station.quaternion.copy(town.quaternion);
    } else {
      station.position.set(2.34 - v.offset, 0, -6.8 - v.gateGap);
      station.quaternion.identity();
    }
    const amt = smoothstep(INSPECTION, INSPECTION + LIFT, v.gateTimer);
    gateArm.rotation.z = amt * 1.5;
    officerArm.rotation.z = lerp(0.92, -0.65, amt) + Math.sin(state.time * 3) * 0.11;
    beaconLights.visible = !v.cleared() && fposmod(state.time, 0.76) < 0.48;
    goLights.visible = v.cleared();
  }

  // Sync passengers
  syncPassengers(d);

  // Camera placement (all 13 views!)
  if (!state.driving) {
    const bob = Math.sin(state.walk) * Math.hypot(state.vel.x, state.vel.y) * 0.011 * (state.options.shake ? 1 : 0.3);
    if (state.watching && (d.hail === 'waiting' || d.hail === 'slowing') && d.gap <= 96 && d.gap > 0) {
      camera.position.set(-3.95, 1.44, -d.gap + 5.7);
      camera.lookAt(-3.3, 0.11, -d.gap);
    } else if (v.camera === 0) {
      camera.position.set(state.player.x, 1.64 + bob, state.player.y);
      camera.rotation.set(state.pitch, state.facing, 0, 'YXZ');
    } else {
      applyCameraPreset(v.camera);
    }
  } else {
    applyCameraPreset(v.camera);
  }
}

function applyCameraPreset(idx) {
  if (idx === 0) {
    const shake = state.options.shake ? 1 : 0.32;
    camera.position.set(1.12, 1.53 + v.lift * shake, -0.406);
    camera.rotation.set(-0.261 + v.dip * shake, -v.steer * 0.092, v.roll * shake * 0.5, 'YXZ');
  } else if (idx === 7 && v.directionMode < 0) {
    camera.position.set(0.24, 1.85, 10.69);
    camera.lookAt(0.24, -0.6, 17.5);
  } else if (idx === 8) {
    camera.position.set(-11, 18, 28);
    camera.lookAt(5, 0, -4);
  } else if (idx === 9) {
    camera.position.set(0.065, 1.614, -0.19);
    camera.lookAt(1.09, 1.057, -0.752);
  } else if (idx === 10) {
    camera.position.set(1.12, 0.402, -0.505);
    camera.lookAt(1.12, 0.158, -1.03);
  } else if (idx === 11) {
    camera.position.set(1.12, 1.291, -0.792);
    camera.lookAt(1.12, 1.112, -1.176);
  } else if (idx === 12) {
    camera.position.set(0.09, 1.66, 0.98);
    camera.lookAt(0.2, 1.24, -1.25);
  } else {
    const pos = [null, [8.6, 2.24, -8.8], [0.24, 4.85, 19], [-8, 2.68, 4], [8.5, 2.68, 4], [0, 1.92, 9.34], [0.25, 4.7, 4], [0.24, 1.76, 10.52]];
    const aim = [null, [0, 0.8, 3.1], [0, 0.85, -4], [0, 0.9, 4], [0, 0.9, 4], [0, 1.2, 0], [0, 0, -11], [0.24, 0.4, 22]];
    camera.position.set(...pos[idx]);
    camera.lookAt(...aim[idx]);
  }
}

/* ==========================================================================
   HUD UPDATE
   ========================================================================== */
function updateHUD() {
  document.getElementById('hud-clock').textContent = d.timestamp();
  document.getElementById('hud-cash').textContent = `₹${d.cash}`;
  document.getElementById('hud-upi').textContent = `₹${d.upi}`;
  document.getElementById('hud-pax').textContent = `${d.riders.length}/44`;
  document.getElementById('hud-fines').textContent = `₹${d.fines()}`;

  if (state.roam) {
    document.getElementById('hud-stop-title').textContent = 'Free Drive Town';
    document.getElementById('hud-stop-sub').textContent = v.pos.y < -240
      ? `Express road • ${Math.max(0, Math.round(v.pos.y - TRACK_END))} m left`
      : 'Street grid • Drive straight for expressway';
  } else {
    const next = d.stops[Math.min(LAST, d.stop + 1)];
    document.getElementById('hud-stop-title').textContent = d.phase === 'moving' ? `→ ${next}` : d.stops[d.stop];
    const dist = state.driving ? v.distance : d.clock * 13.5;
    document.getElementById('hud-stop-sub').textContent =
      d.phase === 'boarding' ? 'Boarding passengers…' :
      d.phase === 'leaving' ? 'Passengers alighting…' :
      d.phase === 'ready' ? (state.driving ? 'Close doors (O) & drive' : `${d.pending()} unpaid • Whistle to depart`) :
      `${Math.round(dist)} m away • ${d.pending()} unpaid`;
  }

  // Driver telemetry
  if (state.driving) {
    document.getElementById('hud-speed').textContent = Math.round(v.speed);
    document.getElementById('hud-gear').textContent = v.directionMode < 0 ? 'R' : (v.gear === 0 ? 'N' : `${v.autoShift ? 'D' : 'M'}${v.gear}`);
    document.getElementById('hud-rpm').textContent = `${Math.round(v.rpm)} rpm`;
    document.getElementById('rpm-fill').style.width = `${clamp((v.rpm / 2800) * 100, 10, 100)}%`;
    document.getElementById('steer-ring').style.transform = `rotate(${v.steer * 125}deg)`;
    document.getElementById('sig-door').classList.toggle('on', v.doors);
    document.getElementById('sig-park').classList.toggle('on', v.handbrake);
    document.getElementById('sig-head').classList.toggle('on', v.head);
    const bl = fposmod(state.time, 1) < 0.5;
    document.getElementById('sig-left').classList.toggle('on', v.indicator === -1 && bl);
    document.getElementById('sig-right').classList.toggle('on', v.indicator === 1 && bl);
    document.getElementById('hud-cam-name').textContent = VIEWS[v.camera];
    document.getElementById('btn-door').classList.toggle('active', v.doors);
    document.getElementById('btn-light').classList.toggle('active', v.head);
    document.getElementById('btn-wipe').classList.toggle('active', v.wipe);
    document.getElementById('btn-rgb').classList.toggle('active', v.rgb);
    document.getElementById('btn-mirrors').classList.toggle('active', state.options.mirrors === 1);
    document.querySelectorAll('.dnr-btn[data-gear]').forEach((b) => {
      const m = b.dataset.gear === 'R' ? -1 : b.dataset.gear === 'N' ? 0 : 1;
      b.classList.toggle('active', v.directionMode === m);
    });
    document.getElementById('btn-park').classList.toggle('active', v.handbrake);
  } else {
    // Conductor hail alert & unpaid markers
    const showHail = d.phase === 'moving' && (d.hail === 'waiting' || d.hail === 'slowing') && d.gap <= 96 && d.gap > 0;
    document.getElementById('hail-alert').classList.toggle('hidden', !showHail);
    updateMarkers();
  }

  // Safety banner
  const sb = document.getElementById('hud-safety');
  let msg = '', cls = '';
  const warn = v.stoppingDistance() + v.speed * 0.32 + 14;
  if (state.roam && v.pos.y < -250 && Math.cos(v.heading) > 0.2 && v.pos.y - TRACK_END < Math.max(125, warn)) {
    msg = `End of road / Brake now • ${Math.max(0, Math.floor(v.pos.y - TRACK_END - 5))} m`;
    cls = 'danger';
  } else if (v.gateGap < Math.max(106, warn) && v.gateGap > -15) {
    if (v.cleared()) { msg = 'CLEAR / Proceed'; cls = 'clear'; }
    else if (v.waiting) {
      msg = v.gateTimer < INSPECTION ? `Police checking • ${(INSPECTION - v.gateTimer).toFixed(1)} s` : 'Gate opening • Wait';
      cls = 'info';
    } else if (v.gateGap <= v.stoppingDistance() + 11) {
      msg = `BRAKE / Stop at the line • ${Math.max(0, Math.ceil(v.gateGap))} m`;
      cls = 'danger';
    } else {
      msg = `Police check / Stop in ${Math.max(0, Math.ceil(v.gateGap))} m`;
    }
  } else if (v.bumpGap < Math.max(72, warn) && v.bumpGap > -10) {
    msg = `Speed breaker • ${Math.max(0, Math.ceil(v.bumpGap))} m / 15 km/h`;
    if (v.speed > 20 && state.driving) cls = 'warn';
  }
  sb.textContent = msg;
  sb.className = `safety-banner ${msg ? cls : 'hidden'}`;
}

function updateMarkers() {
  const layer = document.getElementById('markers-layer');
  layer.innerHTML = '';
  if (state.driving || state.machine || v.camera !== 0) return;
  const w = window.innerWidth, h = window.innerHeight;
  for (const p of d.riders) {
    if (p.done) continue;
    const sp = seatPos(p.seat).add(new THREE.Vector3(0, 1.72, 0));
    sp.project(camera);
    if (sp.z > 1 || sp.z < -1) continue;
    const sx = (sp.x * 0.5 + 0.5) * w;
    const sy = (-sp.y * 0.5 + 0.5) * h;
    if (sx < 10 || sx > w - 10 || sy < 40 || sy > h - 60) continue;
    const chip = document.createElement('button');
    chip.className = 'marker-chip';
    chip.style.left = `${sx}px`;
    chip.style.top = `${sy}px`;
    chip.textContent = '!';
    chip.onclick = () => openTicketMachine(p);
    layer.appendChild(chip);
  }
}

/* ==========================================================================
   MAIN LOOP
   ========================================================================== */
let lastTs = 0;
function tick(ts) {
  requestAnimationFrame(tick);
  if (lastTs === 0) lastTs = ts;
  const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
  // Optional 30 FPS cap
  if (state.options.fps === 0 && ts - lastTs < 30) return;
  lastTs = ts;

  state.time += rawDt;

  if (state.toastTTL > 0) {
    state.toastTTL -= rawDt;
    if (state.toastTTL <= 0) document.getElementById('hud-toast').classList.add('hidden');
  }

  if (state.screen === 'play') {
    if (road.mode !== '') {
      road.encounter(rawDt);
      updateEncounterUI();
      audio.updateEngine(false, 720, 0, 0);
    } else {
      state.journey += rawDt;
      v.wet = state.options.weather === 2;
      if (state.roam) {
        state.travel += v.step(rawDt, d);
      } else {
        d.minutes = fposmod(d.minutes + (rawDt * 75) / 1620, 1440);
        if (state.driving) {
          const moved = v.step(rawDt, d);
          state.travel += moved;
          road.tick(rawDt, d, v, moved, true);
          if (d.phase === 'boarding' || d.phase === 'leaving') d.tick(rawDt);
          if (road.message) { flash(road.message); road.message = ''; audio.play('error', 0.45); }
        } else {
          // Conductor walk & AI driver
          const wDirX = (v.held.has('east') ? 1 : 0) - (v.held.has('west') ? 1 : 0);
          const wDirY = (v.held.has('brake') ? 1 : 0) - (v.held.has('gas') ? 1 : 0);
          const inX = state.padActive ? state.axis.x : wDirX;
          const inY = state.padActive ? state.axis.y : wDirY;
          const len = Math.hypot(inX, inY) || 1;
          const nx = inX / Math.max(1, len), ny = inY / Math.max(1, len);
          const cos = Math.cos(-state.facing), sin = Math.sin(-state.facing);
          const tvx = (nx * cos - ny * sin) * 2.45;
          const tvy = (nx * sin + ny * cos) * 2.45;
          state.vel.x = moveToward(state.vel.x, tvx, rawDt * 15);
          state.vel.y = moveToward(state.vel.y, tvy, rawDt * 15);
          if (Math.hypot(state.vel.x, state.vel.y) > 0.1) state.walk += rawDt * 10;
          state.player.y = clamp(state.player.y + state.vel.y * rawDt, 0.12, 9.41);
          state.player.x = clamp(state.player.x + state.vel.x * rawDt, -0.16, 0.16);

          if (d.phase === 'moving') {
            if (!d.roadside(rawDt)) {
              const sec = v.serviceSeconds(rawDt, d);
              d.tick(sec);
              state.travel += sec * 13.5;
              road.tick(rawDt, d, v, sec * 13.5, false);
            }
          } else {
            d.tick(rawDt);
          }

          if (state.machine && state.scan > 0) {
            state.scan = Math.max(0, state.scan - rawDt);
            if (state.scan === 0) {
              document.getElementById('tm-upi-status').textContent = 'Payment confirmed ✓';
              audio.play('bell', 0.45);
            }
          }
          if (state.machine && state.receipt > 0) {
            state.receipt = Math.max(0, state.receipt - rawDt);
            if (state.receipt === 0) {
              state.machine = false;
              document.getElementById('machine-overlay').classList.remove('active');
            }
          }
        }
        if (d.phase === 'complete') showResults();
      }

      if (v.notice) {
        flash(v.notice);
        if (v.notice.startsWith('Check complete')) audio.play('bell', 0.5);
        else if (v.notice.startsWith('Hard stop')) audio.play('brake', 0.55);
        v.notice = '';
      }
      if (v.impactSound) {
        if (state.driving && v.speed > 4) audio.play('hump', 0.55);
        v.impactSound = false;
      }

      audio.updateEngine(true, v.rpm, v.engineLoad, v.speed);
      updateEncounterUI();
      updateHUD();
      drawMinimap();
    }
  } else {
    audio.updateEngine(false, 720, 0, 0);
  }

  updateWorld3D(rawDt);

  // Main render + optional side mirror viewports
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
  renderer.render(scene, camera);

  if (state.screen === 'play' && state.driving && state.options.mirrors === 1 && road.mode === '') {
    renderer.setScissorTest(true);
    mirrorCamL.position.set(-1.74, 1.81, -1.48);
    mirrorCamL.rotation.set(-0.17, Math.PI - 0.28, 0, 'YXZ');
    const lRect = document.getElementById('mirror-left').getBoundingClientRect();
    renderer.setViewport(lRect.left, h - lRect.bottom, lRect.width, lRect.height);
    renderer.setScissor(lRect.left, h - lRect.bottom, lRect.width, lRect.height);
    renderer.render(scene, mirrorCamL);

    mirrorCamR.position.set(2.22, 1.81, -1.48);
    mirrorCamR.rotation.set(-0.17, Math.PI + 0.28, 0, 'YXZ');
    const rRect = document.getElementById('mirror-right').getBoundingClientRect();
    renderer.setViewport(rRect.left, h - rRect.bottom, rRect.width, rRect.height);
    renderer.setScissor(rRect.left, h - rRect.bottom, rRect.width, rRect.height);
    renderer.render(scene, mirrorCamR);
    renderer.setScissorTest(false);
  }
}

/* ==========================================================================
   INPUT & UI BINDINGS
   ========================================================================== */
function bindEvents() {
  window.addEventListener('resize', () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });

  // Home & menu buttons
  document.getElementById('btn-play').onclick = () => { audio.unlock(); updateRouteUI(); showOverlay('route'); };
  document.getElementById('btn-free').onclick = () => startTrip({ roam: true, back: false, driving: true, shift: 480 });
  document.getElementById('btn-quick').onclick = () => startTrip({ roam: false, back: false, driving: true, shift: 480 });
  document.getElementById('btn-continue').onclick = () => {
    if (!state.resume) return;
    const r = state.resume;
    startTrip({ roam: r.roam, back: r.back, driving: r.driving, shift: r.shift });
    d.stop = r.stop; d.minutes = r.minutes; d.cash = r.cash; d.upi = r.upi; d.mistakes = r.mistakes; d.missed = r.missed; d.xp = r.xp;
    v.pos = { ...r.pos }; v.heading = r.heading;
  };
  document.getElementById('btn-settings-home').onclick = () => { state.settingsBack = 'home'; buildSettingsUI(); showOverlay('settings'); };
  document.getElementById('btn-settings-pause').onclick = () => { state.settingsBack = 'pause'; buildSettingsUI(); showOverlay('settings'); };
  document.getElementById('btn-settings-close').onclick = () => showOverlay(state.settingsBack);
  document.getElementById('btn-settings-done').onclick = () => showOverlay(state.settingsBack);
  document.getElementById('btn-fullscreen-opt').onclick = () => toggleFullscreen();

  document.querySelectorAll('[data-action="home"]').forEach((b) => { b.onclick = () => showOverlay('home'); });
  document.getElementById('btn-swap-route').onclick = () => { state.back = !state.back; updateRouteUI(); };
  document.querySelectorAll('[data-role]').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('[data-role]').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      state.driving = b.dataset.role === 'driver';
    };
  });
  document.querySelectorAll('[data-time]').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('[data-time]').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      state.shift = Number(b.dataset.time);
      updateRouteUI();
    };
  });
  document.getElementById('btn-board').onclick = () => startTrip({ roam: false });

  // Pause & results
  document.getElementById('btn-pause').onclick = () => { saveCheckpoint(); showOverlay('pause'); };
  document.getElementById('btn-resume').onclick = () => showOverlay('play');
  document.getElementById('btn-restart').onclick = () => startTrip();
  document.getElementById('btn-save-home').onclick = () => { saveCheckpoint(); showOverlay('home'); };
  document.getElementById('btn-return-trip').onclick = () => startTrip({ back: !state.back, roam: false });
  document.getElementById('btn-play-again').onclick = () => startTrip();
  document.getElementById('btn-mute').onclick = () => {
    audio.unlock();
    state.options.volume = state.options.volume === 0 ? 4 : 0;
    applySettings();
    writeSave();
  };

  // Driver buttons
  document.querySelectorAll('[data-cmd]').forEach((b) => {
    b.onclick = () => {
      audio.unlock();
      const cmd = b.dataset.cmd;
      if (cmd === 'view') { v.camera = (v.camera + 1) % VIEWS.length; flash(VIEWS[v.camera]); }
      else if (cmd === 'horn') audio.playHorn();
      else {
        const prev = v.doors;
        const msg = v.command(cmd, d);
        if (cmd === 'open' && prev !== v.doors) audio.play('brake', 0.45);
        flash(msg);
      }
    };
  });
  document.getElementById('btn-mirrors').onclick = () => {
    state.options.mirrors = 1 - state.options.mirrors;
    applySettings();
    writeSave();
  };
  document.getElementById('btn-rescue').onclick = () => {
    if (state.roam) { v.pos = { x: -4, y: 36 }; v.heading = 0; v.speed = 0; v.acceleration = 0; v.waiting = false; v.gateSide = 0; }
    else v.offset = 0;
    flash('Bus reset');
  };
  document.querySelectorAll('.dnr-btn[data-gear]').forEach((b) => {
    b.onclick = () => flash(v.selectDrive(b.dataset.gear === 'R' ? -1 : b.dataset.gear === 'N' ? 0 : 1));
  });
  document.getElementById('btn-park').onclick = () => {
    v.handbrake = !v.handbrake;
    flash(v.handbrake ? 'Parking brake ON' : 'Parking brake released');
  };

  // Hold pedals
  document.querySelectorAll('[data-hold]').forEach((b) => {
    const key = b.dataset.hold;
    const on = (e) => { e.preventDefault(); audio.unlock(); v.held.add(key); b.classList.add('pressed'); };
    const off = () => { v.held.delete(key); b.classList.remove('pressed'); };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('pointerleave', off);
  });

  // Steering wheel drag
  const sw = document.getElementById('steer-wheel');
  let steerOrigin = 0;
  sw.addEventListener('pointerdown', (e) => {
    sw.setPointerCapture(e.pointerId);
    v.dragging = true;
    steerOrigin = e.clientX;
    v.analog = 0;
  });
  sw.addEventListener('pointermove', (e) => {
    if (!v.dragging) return;
    v.analog = clamp((e.clientX - steerOrigin) / 72, -1, 1);
  });
  const endSteer = () => { v.dragging = false; v.analog = 0; };
  sw.addEventListener('pointerup', endSteer);
  sw.addEventListener('pointercancel', endSteer);

  // Conductor controls
  const pad = document.getElementById('move-pad');
  const knob = document.getElementById('move-knob');
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); state.padActive = true; });
  pad.addEventListener('pointermove', (e) => {
    if (!state.padActive) return;
    const rect = pad.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const mag = Math.min(36, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    state.axis.x = (Math.cos(ang) * mag) / 36;
    state.axis.y = (Math.sin(ang) * mag) / 36;
    knob.style.transform = `translate(${Math.cos(ang) * mag}px, ${Math.sin(ang) * mag}px)`;
  });
  const endPad = () => { state.padActive = false; state.axis = { x: 0, y: 0 }; knob.style.transform = ''; };
  pad.addEventListener('pointerup', endPad);
  pad.addEventListener('pointercancel', endPad);

  // Drag canvas to look in conductor mode
  canvas.addEventListener('pointerdown', (e) => {
    if (state.screen === 'play' && !state.driving && !state.machine) {
      state.lookActive = true;
      state.lastLook = { x: e.clientX, y: e.clientY };
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (!state.lookActive) return;
    const dx = e.clientX - state.lastLook.x;
    const dy = e.clientY - state.lastLook.y;
    state.lastLook = { x: e.clientX, y: e.clientY };
    state.facing -= dx * 0.005;
    state.pitch = clamp(state.pitch - dy * 0.004, -1.1, 0.8);
  });
  window.addEventListener('pointerup', () => { state.lookActive = false; });

  document.getElementById('btn-locate').onclick = () => {
    const r = nearestUnpaidRider() || d.riders.find((p) => !p.done);
    if (!r) return flash('All tickets issued!');
    const gap = seatPos(r.seat).z - state.player.y;
    v.camera = 0;
    state.facing = gap > 0 ? Math.PI : 0;
    state.pitch = -0.18;
    flash(Math.abs(gap) < 1.65 ? 'Press E or Ticket button' : `Walk forward • ${Math.abs(gap).toFixed(1)} m`);
  };
  document.getElementById('btn-bell').onclick = () => { audio.unlock(); audio.play('bell', 0.55); };
  document.getElementById('btn-whistle').onclick = () => {
    audio.unlock();
    if (d.phase === 'moving' && d.callStop()) { audio.play('whistle', 0.6); flash('Stopping for passenger'); }
    else if (d.depart()) { audio.play('whistle', 0.6); flash('Departing!'); }
    else flash('Wait for stop');
  };
  document.getElementById('btn-ticket').onclick = () => openTicketMachine(nearestUnpaidRider());
  document.getElementById('btn-watch-hail').onclick = () => { state.watching = !state.watching; };
  document.getElementById('btn-stop-hail').onclick = () => {
    if (d.callStop()) { audio.play('whistle', 0.6); flash('Stopping for waving rider!'); }
  };
  document.getElementById('btn-skip').onclick = () => {
    if (d.pending() === 0 && !v.waiting && d.phase === 'moving') {
      v.roadInfo(d, false);
      if (d.hail === 'waiting' && d.gap > 90) {
        d.clock -= (d.gap - 85) / 13.5; d.gap = 85;
      } else {
        if (d.hail === 'waiting') d.hail = 'missed';
        if (!v.cleared() && v.gateGap < 500) { d.clock -= Math.max(0, v.gateGap - 44) / 13.5; flash('Stopping for inspection'); }
        else d.clock = Math.min(d.clock, 1.5);
      }
    } else flash('Issue all tickets first');
  };
  document.getElementById('btn-cond-view').onclick = () => { v.camera = (v.camera + 1) % VIEWS.length; flash(VIEWS[v.camera]); };

  // Ticket machine controls
  document.getElementById('btn-tm-close').onclick = () => { state.machine = false; document.getElementById('machine-overlay').classList.remove('active'); };
  document.getElementById('btn-mode-cash').onclick = () => {
    state.digital = false; state.scan = -1;
    document.getElementById('btn-mode-cash').classList.add('active');
    document.getElementById('btn-mode-upi').classList.remove('active');
    document.getElementById('tm-cash-box').classList.remove('hidden');
    document.getElementById('tm-upi-box').classList.add('hidden');
  };
  document.getElementById('btn-mode-upi').onclick = () => {
    state.digital = true; state.scan = -1;
    document.getElementById('btn-mode-upi').classList.add('active');
    document.getElementById('btn-mode-cash').classList.remove('active');
    document.getElementById('tm-upi-box').classList.remove('hidden');
    document.getElementById('tm-cash-box').classList.add('hidden');
    generateDemoQR();
  };
  document.querySelectorAll('.coin-btn[data-add]').forEach((b) => {
    b.onclick = () => { state.change = Math.min(200, state.change + Number(b.dataset.add)); updateTicketReadout(); audio.play('coin', 0.4); };
  });
  document.getElementById('btn-clear-change').onclick = () => { state.change = 0; updateTicketReadout(); };
  document.getElementById('btn-gen-qr').onclick = () => {
    if (state.selectedDest < 0) return (document.getElementById('tm-warning').textContent = 'Choose a destination first');
    if (state.selectedDest !== state.focusRider.dest) { audio.play('error', 0.45); return (document.getElementById('tm-warning').textContent = 'Check destination first'); }
    generateDemoQR();
    state.scan = 1.6;
    document.getElementById('tm-upi-status').textContent = 'Waiting for demo scan…';
    document.getElementById('tm-warning').textContent = '';
    audio.play('coin', 0.35);
  };
  document.getElementById('btn-ask-exact').onclick = () => askChange('exact');
  document.getElementById('btn-ask-small').onclick = () => askChange('small');
  function askChange(kind) {
    const r = state.focusRider;
    if (!r) return;
    if (r.id % 3 !== 1) {
      r.paid = d.fares[r.origin][r.dest];
      state.change = 0;
      document.getElementById('tm-reply-ta').textContent = 'இந்தாங்க, சரியான காசு.';
    } else {
      document.getElementById('tm-reply-ta').textContent = 'சில்லறை இல்லைங்க. யூபிஐல போடவா?';
    }
    document.getElementById('tm-dialogue-ta').textContent = kind === 'exact' ? 'சில்லறை கரெக்டா கொடுங்க.' : 'சில்லறை இல்லம்மா, சில்லறை இருக்கா?';
    updateTicketReadout();
  }
  document.getElementById('btn-print-ticket').onclick = () => {
    if (state.selectedDest < 0) return (document.getElementById('tm-warning').textContent = 'Select a stop');
    if (state.digital && state.scan !== 0) return (document.getElementById('tm-warning').textContent = 'Wait for UPI confirmation');
    const err = d.issue(state.focusRider, state.selectedDest, state.change, state.digital);
    if (err) {
      audio.play('error', 0.45);
      document.getElementById('tm-warning').textContent = err;
    } else {
      audio.play('print', 0.55);
      state.receipt = 1.5;
      const fare = d.fares[state.focusRider.origin][state.selectedDest];
      document.getElementById('rec-body').innerHTML =
        `<div>${d.stops[state.focusRider.origin]} → ${d.stops[state.selectedDest]}</div>` +
        `<div style="font-size:20px;font-weight:900;margin:6px 0">₹${fare}</div>` +
        `<div>${state.digital ? 'UPI DEMO' : 'CASH'} • ${d.timestamp()}</div>`;
      document.getElementById('tm-receipt').classList.remove('hidden');
      flash('Ticket issued +10 XP');
    }
  };

  // Keyboard
  const keyMap = {
    KeyW: 'gas', ArrowUp: 'gas',
    KeyS: 'brake', ArrowDown: 'brake',
    KeyA: 'west', ArrowLeft: 'west',
    KeyD: 'east', ArrowRight: 'east',
    KeyC: 'clutch'
  };
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    audio.unlock();
    if (e.code === 'F11') { e.preventDefault(); toggleFullscreen(); return; }
    if (state.screen === 'home' && e.code === 'F2') { startTrip({ roam: false, driving: true, shift: 480 }); return; }
    if (e.code === 'Escape') {
      if (state.screen === 'play' && state.machine) { state.machine = false; document.getElementById('machine-overlay').classList.remove('active'); }
      else if (state.screen === 'play') { saveCheckpoint(); showOverlay('pause'); }
      else if (state.screen === 'pause') showOverlay('play');
      else if (state.screen === 'settings') showOverlay(state.settingsBack);
      else if (state.screen === 'route') showOverlay('home');
      return;
    }
    if (state.screen !== 'play') return;
    if (keyMap[e.code]) v.held.add(keyMap[e.code]);
    if (state.driving) {
      if (e.code === 'KeyH') audio.playHorn();
      if (e.code === 'KeyO') { const prev = v.doors; flash(v.command('open', d)); if (prev !== v.doors) audio.play('brake', 0.45); }
      if (e.code === 'KeyL') flash(v.command('light', d));
      if (e.code === 'KeyP') flash(v.command('wipe', d));
      if (e.code === 'KeyK') flash(v.command('rgb', d));
      if (e.code === 'KeyZ') v.command('left', d);
      if (e.code === 'KeyX') v.command('right', d);
      if (e.code === 'KeyE') flash(v.command('up', d));
      if (e.code === 'KeyQ') flash(v.command('down', d));
      if (e.code === 'KeyJ') flash(v.selectDrive(1));
      if (e.code === 'KeyN') flash(v.selectDrive(0));
      if (e.code === 'KeyR') flash(v.selectDrive(-1));
      if (e.code === 'Space') { e.preventDefault(); v.handbrake = !v.handbrake; flash(v.handbrake ? 'Parking brake' : 'Brake released'); }
      if (e.code === 'KeyM') { state.options.mirrors = 1 - state.options.mirrors; applySettings(); writeSave(); }
      if (e.code === 'KeyV') { v.camera = (v.camera + 1) % VIEWS.length; flash(VIEWS[v.camera]); }
      if (e.code === 'KeyF') v.camera = 10;
      if (e.code === 'KeyI') v.camera = 11;
      if (e.code === 'KeyB') v.camera = 12;
      if (e.code === 'Digit0') v.camera = 9;
      if (/^Digit[1-9]$/.test(e.code)) { v.camera = Number(e.code.slice(5)) - 1; flash(VIEWS[v.camera]); }
    } else if (!state.machine) {
      if (e.code === 'KeyE' || e.code === 'KeyT') openTicketMachine(nearestUnpaidRider());
      if (e.code === 'KeyB') audio.play('bell', 0.55);
      if (e.code === 'Space') { e.preventDefault(); document.getElementById('btn-whistle').click(); }
      if (e.code === 'KeyV') { v.camera = (v.camera + 1) % VIEWS.length; flash(VIEWS[v.camera]); }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (keyMap[e.code]) v.held.delete(keyMap[e.code]);
  });
}

function toggleFullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
}

/* ==========================================================================
   BOOT & ASSET LOADING
   ========================================================================== */
async function boot() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  loadSave();
  updateContinueBtn();
  applySettings();
  bindEvents();

  const bar = document.getElementById('loading-bar');
  const status = document.getElementById('loading-status');
  const setProgress = (pct, msg) => {
    bar.style.width = `${Math.round(pct)}%`;
    if (msg) status.textContent = msg;
  };

  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();
  const mtlLoader = new MTLLoader();
  const objLoader = new OBJLoader();

  setProgress(12, 'Loading NSR coach model (Krishna.glb)…');
  const [coachGltf, vinylTex, fabricTex, roofTex, standObj] = await Promise.all([
    gltfLoader.loadAsync('assets/models/Krishna.glb').catch(() => null),
    texLoader.loadAsync('assets/textures/nsr_panels.webp').catch(() => null),
    texLoader.loadAsync('assets/textures/Krishna_fabric.png').catch(() => null),
    texLoader.loadAsync('assets/textures/Krishna_roof.png').catch(() => null),
    (async () => {
      try {
        mtlLoader.setPath('assets/models/');
        const mats = await mtlLoader.loadAsync('stand.mtl');
        mats.preload();
        objLoader.setMaterials(mats);
        objLoader.setPath('assets/models/');
        return await objLoader.loadAsync('stand.obj');
      } catch {
        return null;
      }
    })()
  ]);

  setProgress(62, 'Assembling Mettupalayam terminal & corridor…');
  if (coachGltf && coachGltf.scene) {
    const coach = coachGltf.scene;
    coach.position.set(0.24, -1.125, 4.33);
    coach.scale.set(1.26, 1.02, 1.03);
    coach.traverse((obj) => {
      if (obj.isMesh && obj.name !== 'Saloon') {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (!m) return;
          if (['white', 'blue', 'lime', 'navy', 'side', 'front'].includes(m.name)) {
            m.map = null;
            m.color.set(m.name === 'lime' ? '#ffd567' : '#03c8e1');
            m.roughness = 0.32;
            m.metalness = 0.12;
          }
        });
      }
      if (obj.name === 'Door_Front' || obj.name === 'Door_Rear') {
        obj.userData.closed = obj.position.clone();
        doors.push(obj);
      }
      if (['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'].includes(obj.name)) {
        wheels.push(obj);
      }
    });
    if (vinylTex) buildLiveryWrap(coach, vinylTex);
    coachFrame.add(coach);
    coachFrame.updateMatrixWorld(true);
    // Keep wheels attached to unsprung root
    wheels.forEach((w) => {
      scene.attach(w);
      wheelHubs.push(w.position.clone());
    });
  }

  buildInteriorAndExteriorDetails(fabricTex, roofTex);
  buildScenicWorld(standObj);
  buildPatrolAndTraffic();

  setProgress(82, 'Loading bus horn & diesel audio…');
  await audio.loadAll((frac) => setProgress(82 + frac * 17));

  setProgress(100, 'Ready!');
  setTimeout(() => {
    showOverlay('home');
    requestAnimationFrame(tick);
  }, 220);
}

boot();
