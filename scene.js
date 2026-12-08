(() => {
  'use strict';
  const { rules } = SchoolData;
  const PI = Math.PI, TAU = PI * 2;
  const { sin, cos, min, max, hypot } = Math;
  const add = (a, b) => a.map((n, i) => n + b[i]);
  const sub = (a, b) => a.map((n, i) => n - b[i]);
  const scale = (v, n) => v.map(x => x * n);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = v => scale(v, 1 / (hypot(...v) || 1));
  const clamp = (n, a, b) => max(a, min(b, n));
  const mix = (a, b, f) => a + (b - a) * f;
  const colorCache = new Map();
  const rgb = hex => {
    if (!colorCache.has(hex)) colorCache.set(hex, [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
    return colorCache.get(hex);
  };
  const keyLight = unit([-.36,.88,.32]);
  const lit = (color, normal, unlit) => {
    const brightness = unlit ? 1 : .61 + max(0, dot(normal, keyLight)) * .39 + max(0,-normal[2]) * .09;
    return color.map((c, i) => clamp(c * brightness + [.015,.018,.029][i], 0, 1));
  };
  const triangle = (mesh, a, b, c, paint, unlit = false, opacity = 1) => {
    const rgbPaint = typeof paint === 'string' ? rgb(paint) : paint;
    const tint = lit(rgbPaint, unit(cross(sub(b,a),sub(c,a))), unlit);
    for (const p of [a,b,c]) mesh.push(...p, ...tint, opacity);
  };
  const quad = (m, a, b, c, d, paint, unlit = false, opacity = 1) => {
    triangle(m,a,b,c,paint,unlit,opacity);
    triangle(m,a,c,d,paint,unlit,opacity);
  };
  const plane = (m, x1,z1,x2,z2,y,c,on = false) =>
    quad(m,[x1,y,z1],[x1,y,z2],[x2,y,z2],[x2,y,z1],c,on);
  function box(m, p, s, color, transform = x => x, glow = false) {
    const v = [
      [-1,-1,-1],[-1,-1,1],[1,-1,1],[1,-1,-1],
      [-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]
    ].map(t => transform(t.map((n,i) => p[i] + n * s[i] / 2)));
    for (const [a,b,c,d] of [[4,5,6,7],[1,0,3,2],[5,1,2,6],[3,0,4,7],[0,1,5,4],[2,3,7,6]]) {
      quad(m,v[a],v[b],v[c],v[d],color,glow);
    }
  }
  function rod(m,a,b,start,end,paint,sides = 7,transform = x => x, ellipse = 1, glow = false) {
    const axis = unit(sub(b,a));
    const x = unit(cross(axis, Math.abs(axis[1]) > .9 ? [0,0,1] : [0,1,0]));
    const y = scale(unit(cross(axis,x)), ellipse);
    const pa = [], pb = [];
    for (let i = 0; i < sides; i++) {
      const at = (i + .5) / sides * TAU;
      const ray = add(scale(x,cos(at)), scale(y,sin(at)));
      pa.push(transform(add(a,scale(ray,start))));
      pb.push(transform(add(b,scale(ray,end))));
    }
    const top = transform(b), bottom = transform(a);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      quad(m,pa[i],pa[j],pb[j],pb[i],paint,glow);
      triangle(m,bottom,pa[j],pa[i],paint,glow);
      triangle(m,top,pb[i],pb[j],paint,glow);
    }
  }
  function ring(m,x,z,r,width,y,c,start = 0,end = TAU,n = 56) {
    for (let i = 0; i < n; i++) {
      const a = mix(start,end,i/n), b = mix(start,end,(i+1)/n);
      const p = (angle, rad) => [x+cos(angle)*rad,y,z+sin(angle)*rad];
      quad(m,p(a,r-width),p(b,r-width),p(b,r),p(a,r),c,true);
    }
  }
  function line(m,x1,z1,x2,z2,w,y,c) {
    const l = hypot(x2-x1,z2-z1);
    const d = [(z2-z1)/l*w/2, -(x2-x1)/l*w/2];
    quad(m,[x1+d[0],y,z1+d[1]],[x2+d[0],y,z2+d[1]],[x2-d[0],y,z2-d[1]],[x1-d[0],y,z1-d[1]],c,true);
  }
  function rectangle(m,x1,z1,x2,z2,w,y,c) {
    line(m,x1,z1,x2,z1,w,y,c); line(m,x2,z1,x2,z2,w,y,c);
    line(m,x2,z2,x1,z2,w,y,c); line(m,x1,z2,x1,z1,w,y,c);
  }
  const seeded = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

  function letter(m, symbol, center, size, tint) {
    const shapes = symbol === 'S'
      ? [[-.15,.30,.64,.13],[-.40,.13,.14,.35],[0,0,.64,.13],[.32,-.13,.14,.33],[.05,-.30,.64,.13]]
      : [[0,.27,.69,.15],[0,-.055,.17,.63]];
    for (const [x,y,w,h] of shapes) {
      box(m,[center[0]+x*size,center[1]+y*size,center[2]],[w*size,h*size,.019],tint,undefined,true);
    }
  }
  function flag(m,x,y,z,s,body,mark,ink) {
    box(m,[x,y+.75*s,z],[1.58*s,.068,.15],'#aab7bd');
    const a = [x-.67*s,y+.73*s,z], b = [x-.67*s,y-.47*s,z];
    const c = [x+.67*s,y-.47*s,z], d = [x+.67*s,y+.73*s,z];
    quad(m,a,b,c,d,body,true);
    triangle(m,b,[x,y-.81*s,z],c,body,true);
    letter(m,mark,[x,y+.01*s,z+.017],s,ink);
  }
  function gym(m) {
    const random = seeded(2104);
    const wood = ['#986c52','#a77b5c','#af8160','#b18567','#9e7053','#aa7958'];
    plane(m,-16,-14,16,14,-.03,'#5b4a48',true);
    for (let z = -12; z < 12; z += .32) {
      for (let x = -15; x < 15;) {
        const w = 1.7 + random() * 1.65;
        plane(m,x+.014,z+.012,min(15,x+w),z+.315,0,wood[(random()*wood.length)|0],true);
        x += w;
      }
    }
    const court = '#e1d7b6';
    rectangle(m,-6,-6,6,6,.052,.013,'#f0bf48');
    rectangle(m,-10,-4.35,10,4.35,.052,.011,court);
    line(m,0,-4.35,0,4.35,.055,.012,court);
    ring(m,0,0,1.56,.06,.012,court);
    ring(m,0,0,1.36,.033,.012,'#dec072');
    for (const s of [-1,1]) {
      plane(m,min(s*10,s*6.9),-1.6,max(s*10,s*6.9),1.6,.008,'#39525c',true);
      rectangle(m,min(s*10,s*6.9),-1.6,max(s*10,s*6.9),1.6,.052,.014,court);
      ring(m,s*6.9,0,1.54,.05,.013,court,s > 0 ? PI / 2 : -PI/2,s > 0 ? 3*PI/2 : PI/2,28);
      box(m,[s*11.4,1.9,-.03],[.14,3.9,.14],'#536978');
      box(m,[s*10.5,3.04,0],[.105,.89,1.62],'#d7dfe0');
      box(m,[s*10.43,3.01,0],[.035,.46,.68],'#788b8e');
      ring(m,s*10.04,0,.23,.04,2.85,'#f1944d');
    }
    for (let i = -6; i < 7; i++) {
      box(m,[i*2.27,3.58,-10],[2.23,7.2,.35],'#30414d');
      box(m,[i*2.27,4.1,-9.78],[1.95,3.0,.044], i % 3 === 0 ? '#bfd1c3' : '#769ca9',undefined,true);
      box(m,[i*2.27,4.10,-9.744],[.05,3.0,.035],'#485761',undefined,true);
      for (const y of [3.09,4.04,5.03]) box(m,[i*2.27,y,-9.74],[1.95,.06,.04],'#495a65');
      box(m,[i*2.27,2.28,-9.58],[2.23,.11,.26],'#697a79');
      box(m,[i*2.27+1.07,3.55,-9.65],[.12,7.15,.52],'#455460');
      box(m,[i*2.27,6.3,-2],[.18,.24,15.3],'#4c555e');
      if (i % 2 === 0) box(m,[i*2.27,6.16,-2.6],[1.23,.06,.29],'#f8edc7',undefined,true);
    }
    for (let level=0; level<4; level++) {
      for(let i=-11;i<=11;i++) {
        const z = -7.25 - level*.53;
        box(m,[i*.97,.14+level*.21,z],[.946,.27+level*.42,.45], level%2 ? '#263841' : '#334953');
        if (random() < .46) {
          const x = i*.97 + (random()-.5)*.32;
          const y = .43 + level*.44;
          box(m,[x,y,z],[.23,.36,.18],random() > .74 ? '#a97b32' : '#4b5566');
          box(m,[x,y+.24,z+.01],[.14,.16,.15],random() > .52 ? '#a78474' : '#79635d');
        }
      }
    }
    for (const x of [-6.9,0,6.9]) flag(m,x,4.5,-7.85,x ? 1.02 : 1.29,'#d5a12c','S','#29282c');
    for(const x of [-6,6]) for (const z of [-6,6]) {
      box(m,[x,.06,z],[.48,.12,.48],'#ddaf44');
    }
  }
  function roof(m) {
    const random = seeded(1607);
    const floors = ['#393447','#43384e','#40374a','#493c52','#4f4254'];
    plane(m,-10,-9,10,9,-.02,'#231f2f');
    for (let x=-10;x<10;x++) for(let z=-9;z<9;z++) {
      plane(m,x+.012,z+.012,x+.993,z+.993,0,floors[(random()*floors.length)|0],true);
    }
    plane(m,-5.98,-5.98,5.98,5.98,.008,'#60364b',true);
    for (let i=-5;i<=5;i++) {
      line(m,-5.97,i,5.97,i,.012,.010,'#704255');
      line(m,i,-5.97,i,5.97,.012,.010,'#704255');
    }
    rectangle(m,-6,-6,6,6,.070,.016,'#f1ab98');
    rectangle(m,-5.45,-4.23,5.45,4.23,.04,.016,'#c7999f');
    line(m,0,-4.23,0,4.23,.04,.016,'#c7999f');
    ring(m,0,0,1.72,.063,.016,'#f4ac9c');
    ring(m,0,0,1.49,.031,.017,'#b8788c');
    for (const side of [-1,1]) {
      ring(m,side*4.7,0,1.68,.045,.016,'#c7999f',side > 0 ? PI/2 : -PI/2,side > 0 ? 3*PI/2 : PI/2,26);
    }
    box(m,[0,.22,-7.96],[18,.44,.42],'#3b2d44');
    for(let x=-9;x<=9;x+=1.5) box(m,[x,1.24,-8],[.052,2.49,.049],'#665367');
    for(const y of [.43,1.15,1.86,2.48]) box(m,[0,y,-8],[18,.033,.038],'#69566c');
    for(let x=-9;x<9;x+=.26) box(m,[x,1.43,-8],[.014,1.91,.017],'#56465c');
    flag(m,-5.7,1.78,-7.82,.80,'#7c2d48','T','#f2b5b1');
    flag(m,5.7,1.78,-7.82,.80,'#7c2d48','T','#f2b5b1');
    for(const x of [-8.4,8.4]) {
      box(m,[x,2.05,-6.9],[.075,4.1,.075],'#585064');
      box(m,[x,4.10,-6.9],[.64,.22,.28],'#45394e');
      box(m,[x,4.09,-6.74],[.55,.12,.027],'#ffe4b2',undefined,true);
    }
    const buildings = ['#302d46','#3e354f','#4c3e58','#53425a','#57495e'];
    for (let row = 0; row < 3; row++) {
      for (let i=-12;i<=12;i++) {
        const x = i * (3.4 + row*.49) + random()*1.4;
        const z = -15 - row*7 - random()*2.2;
        const w = 1.65 + random()*1.40;
        const heightRandom = random();
        const h = 2.2 + heightRandom*(abs(i)<3?2.4:5.3) + row*.93;
        const y = h/2 - 3.0;
        box(m,[x,y,z],[w,h,1.7],buildings[(random()*buildings.length)|0],undefined,true);
        if (i % 4 === 0) box(m,[x,y+h/2+.65,z],[.052,1.3,.051],'#4b3b52',undefined,true);
        for(let iy=.38;iy<h-.25;iy+=.45) for(let ix=.28;ix<w-.16;ix+=.39) {
          if (random() < .41) box(m,[x-w/2+ix,y-h/2+iy,z+.859],[.13,.11,.017],
            random()<.37 ? '#f1ac82' : '#837392',undefined,true);
        }
      }
    }
  }

  function pose(f, frame, grapple, origin=f) {
    const looking = f.facing;
    const { colors, size, look } = f.model;
    const { jacket, trim, pants, shoes, skin, hair } = colors;
    const contact = f.attack;
    const move = contact?.move;
    const animation = move?.animation;
    const progress = contact ? contact.age / move.startup : 0;
    const recoil = contact ? (contact.age - move.startup - move.active) / move.recovery : 0;
    const strike = contact ? progress < 1 ? progress ** 2.5 : max(0,1-recoil) ** 2 : 0;
    const wind = contact && progress < 1 ? sin(progress * PI) : 0;
    const gait = f.state === 'move' || f.state === 'side' ? sin(f.walk * 9.2) : 0;
    const crouch = f.state === 'crouch' || animation === 'sweep';
    const flat = f.state === 'down' || f.state === 'ko';
    const hurt = f.state === 'hit' ? min(1,f.stun/13) : 0;
    const block = f.state === 'guard' || f.guard === 'stand';
    const grabbed = grapple?.target === f;
    const grappler = grapple?.f === f;
    const offset = crouch ? .29 : 0;
    const bob = sin(frame/12 + f.index) * .021 + Math.abs(gait)*.028;
    const lean = wind * -.14 + strike * .20 - hurt * .24 + (grappler ? .25 : 0) - (grabbed ? .23 : 0);
    const tilt = flat ? 1.26 : f.air ? -.19 : 0;
    const forward = (x,z) => [x * looking[0] - z * looking[1], x * looking[1] + z * looking[0]];
    const transform = p => {
      const x = p[0] * size[1], y = p[1] * size[0], z = p[2] * size[1];
      const [dx,dz] = forward(x*cos(tilt)-y*sin(tilt),z);
      return [origin.x+dx, origin.height + max(.025,(flat ? .31 : 0) + x*sin(tilt)+y*cos(tilt)), origin.z+dz];
    };
    const m = [];
    const s = (a,b,r1,r2,paint,n,ellipse = 1) => rod(m,a,b,r1,r2,paint,n,transform,ellipse);
    const b = (p,dim,paint) => box(m,p,dim,paint,transform);
    const q = (a,b,c,d,col) => quad(m,transform(a),transform(b),transform(c),transform(d),col,true);
    const waist = .98-offset+bob;
    const shoulder = 1.51-offset+bob;
    s([0,waist-.10,0],[.02,waist+.10,0],.136,.160,pants,9,1.14);
    s([.02,waist+.02,0],[lean,shoulder,0],.146,.169,jacket,10,1.29);
    s([lean,shoulder-.03,0],[lean+.012,shoulder+.095,0],.156,.094,jacket,9,1.32);
    s([lean+.02,shoulder+.06,0],[lean+.02,shoulder+.22,0],.069,.075,skin,8);
    q([lean+.158,shoulder+.031,-.085],[.178,waist+.046,-.055],
      [.178,waist+.046,.05],[lean+.158,shoulder+.031,.081],'#ded6cc');
    q([lean+.164,shoulder+.018,-.021],[.185,waist+.086,-.016],[.186,waist+.087,.019],[lean+.166,shoulder+.016,.018],trim);
    q([lean+.129,shoulder+.02,.108],[.153,waist+.10,.08],[.173,waist+.065,.05],[lean+.153,shoulder+.05,.071],trim);
    b([lean+.09,shoulder-.17,.195],[.086,.102,.024],look === 'band' || look === 'judo' ? '#51423b' : '#ae455a');
    b([lean+.09,shoulder-.16,.209],[.040,.051,.010],look === 'band' || look === 'judo' ? '#e4ba4f' : '#dec6ba');
    if (look === 'hood') s([lean-.087,shoulder-.11,0],[lean-.104,shoulder+.085,0],.102,.128,trim,8,1.6);

    const headX = lean + .032 - hurt * .015;
    const y = shoulder + .25 + (animation === 'lift' ? strike*.055 : 0);
    s([headX+.018,y-.086,0],[headX+.009,y-.018,0],.069,.103,skin,9,.88);
    s([headX+.009,y-.018,0],[headX-.01,y+.116,0],.103,.108,skin,10,.88);
    s([headX-.012,y+.072,0],[headX-.034,y+.185,0],.115,.076,hair,11,.95);
    b([headX+.098,y+.027,0],[.068,.042,.039],skin);
    for (const side of [-1,1]) {
      b([headX+.064,y+.055,side*.078],[.033,.022,.022],'#29242a');
      b([headX+.066,y+.079,side*.082],[.044,.013,.021],hair);
      const ear = [headX-.023,y+.004,side*.088];
      b(ear,[.041,.066,.024],skin);
      s([headX-.09,y-.048,side*.044],[headX-.069,y+.123,side*.064],.047,.057,hair,7);
      if (look === 'glasses') {
        b([headX+.091,y+.055,side*.057],[.025,.035,.069],'#363340');
        b([headX+.106,y+.055,side*.057],[.010,.019,.048],'#a0a5ae');
      }
      if (look === 'band') {
        s([headX-.18,y-.26,side*.088],[headX-.052,y+.107,side*.085],.038,.068,hair,8);
        s([headX-.16,y-.23,side*.114],[headX-.042,y+.10,side*.101],.016,.015,'#a53970',6);
        s([headX-.017,y-.137,side*.088],[headX-.019,y-.192,side*.100],.039,.040,trim,7);
      }
    }
    for (let i=0;i<5;i++) {
      const a = (i/4-.5)*2;
      const height = look === 'hood' ? .065 : .038;
      const c = look === 'hood' && i%2 ? '#c2915f' : hair;
      s([headX+.076-abs(a)*.024,y+.097-(i%2)*.033,a*.073],
        [headX+.018,y+.146+height*(1-abs(a)),a*.058],.019,.044,c,5);
    }

    const motion = animation === 'jab' || animation === 'body' || animation === 'grab' ? -1 : 1;
    for (const side of [-1,1]) {
      const fastArm = side === motion || animation === 'drive' || animation === 'grab';
      const reach = fastArm && ['jab','cross','body','lift','drive','grab'].includes(animation) ? strike : 0;
      const shoulderPos = [lean,shoulder-.07,side*.205];
      const elbow = [lean+.09+reach*.29,shoulder-.32+reach*.16,side*(.23+wind*.05)];
      const wrist = [lean+.29+reach*.40+(block?.035:0),shoulder-.184+reach*(animation==='lift'?.38:.13)+(block?.19:0),
        side*(.165-reach*.045)];
      if (animation === 'body') { wrist[1] -= .25*reach; elbow[1] -= .12*reach; }
      if (hurt) { elbow[0] -= .22*hurt; wrist[0] -= .32*hurt; }
      s(shoulderPos,elbow,.089,.066,jacket,7);
      s(elbow,wrist,.066,.046,jacket,7);
      s(add(wrist,[-.042,-.005,0]),wrist,.051,.049,trim,7);
      s(wrist,add(wrist,[.084,.023,0]),.052,.045,skin,7);

      const front = side === 1;
      const kick = ['kick','round','sweep'].includes(animation) && (animation==='kick' ? front : !front);
      const leg = kick ? strike : 0;
      const bootHeight = kick ? animation === 'sweep' ? .26 : animation === 'round' ? 1.29 : 1.00 : 0;
      const hip = [0,waist-.073,side*.104];
      const knee = [(front?.15:-.12)+gait*.15*side+leg*.36+(crouch?.13:0),
        .49-offset*.68+leg*.42,side*(.140+leg*.07)];
      const heel = [(front?.25:-.28)+gait*.24*side+leg*.69,
        .093+max(0,gait*side)*.075+leg*bootHeight,side*(.174+leg*(animation==='round'?.25:.051))];
      s(hip,knee,.108,.078,pants,8);
      s(knee,heel,.077,.058,pants,7);
      b(add(heel,[.055,-.020,0]),[.236,.113,.144],shoes);
      b(add(heel,[.062,-.071,0]),[.238,.025,.154],look === 'band' ? '#27232d' : '#9ba0a6');
      if (look === 'band') b(add(knee,[.016,-.026,side*.063]),[.092,.16,.024],'#4a394a');
    }
    return m;
  }
  const abs = Math.abs;

  function program(gl) {
    const vertex = `
      attribute vec3 point, paint; attribute float alpha;
      uniform vec3 eye, camRight, camUp, camForward;
      uniform vec2 field;
      varying vec4 tint; varying float depth;
      void main() {
        vec3 d = point - eye;
        depth = dot(d, camForward);
        gl_Position = vec4(dot(d,camRight)*field.x, dot(d,camUp)*field.y, depth*1.005-.36, depth);
        tint=vec4(paint,alpha);
      }`;
    const fragment = `
      precision mediump float;
      uniform vec3 fog;
      varying vec4 tint; varying float depth;
      void main() {
        gl_FragColor = vec4(mix(tint.rgb,fog,min(.84,max(0.,(depth-6.)*.026))),tint.a);
      }`;
    const p = gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return p;
  }

  class Scene {
    constructor(canvas, effects) {
      this.canvas = canvas;
      this.effects = effects;
      this.ctx = effects?.getContext('2d');
      this.cache = new Map();
      this.particles = [];
      this.flashes = [];
      this.camera = [0,2.22,5.74];
      this.target = [0,.99,0];
      this.shake = 0;
      this.random = seeded(70421);
      const gl = canvas.getContext('webgl',{ alpha: true, antialias: true, stencil:true, premultipliedAlpha: false });
      this.gl = gl;
      if (!gl) {
        this.fallback = canvas.getContext('2d');
        return;
      }
      this.program = program(gl);
      this.attr = ['point','paint','alpha'].map(s => gl.getAttribLocation(this.program,s));
      this.uniform = Object.fromEntries(['eye','camRight','camUp','camForward','field','fog'].map(s => [s,gl.getUniformLocation(this.program,s)]));
      this.actorBuffer = gl.createBuffer();
      try {
        this.modelRenderer = new SchoolFighterRenderer(gl,()=>{
          const frame = this.inspectionFrame;
          if (frame && canvas.isConnected) this.render(frame.match,{ inspection:frame.inspection, performing:frame.performing, advance:false });
        });
      } catch (error) {
        console.warn('Photo-textured fighter renderer unavailable',error);
      }
      gl.enable(gl.DEPTH_TEST);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.BLEND);
    }
    staticMesh(stage) {
      if (!this.cache.has(stage)) {
        const data = [];
        if (stage === 'ST-02') roof(data);
        else gym(data);
        const vertices = new Float32Array(data);
        const gl = this.gl;
        let buffer;
        if (gl) {
          buffer = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
          gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
        }
        this.cache.set(stage,{ vertices,buffer });
      }
      return this.cache.get(stage);
    }
    setCamera(match, width, height, overview, inspection) {
      const f = match.fighters;
      if(inspection==='selection') {
        // Leave the outer thirds clear for each fighter's name and school.
        this.view={eye:[0,1.34,3.20],camForward:unit([0,-.34,-3.20]),camRight:[1,0,0],
          camUp:unit([0,3.20,-.34]),field:[2.57/(width/height),2.57],width,height};
        return;
      }
      const a=match.presentationPosition(f[0]), b=match.presentationPosition(f[1]);
      const yaw = inspection ? 0 : match.yaw || 0;
      const dx = b.x-a.x, dz = b.z-a.z;
      const gap = hypot(dx,dz);
      const tx = overview ? 0 : inspection ? a.x : (a.x+b.x)*.5;
      const tz = overview ? 0 : inspection ? a.z : (a.z+b.z)*.5;
      const airborne = max(a.height,b.height);
      const portrait = inspection === 'portrait';
      const portraitY = 1.627*f[0].model.size[0];
      const scaleY=f[0].model.size[0];
      const studioDistance=f[0].model.id==='CH-01'?2.96:2.76;
      const wide = overview ? 9.55 : portrait ? .97*scaleY : inspection ? studioDistance*scaleY
        : max(4.10,gap*.66+2.15,(gap+1.95)*1.32/(width/height))+.66*airborne;
      const offset = inspection ? 0 : .17;
      const ideal = [tx-sin(yaw)*wide+offset*cos(yaw),overview?4.25:portrait?portraitY+.04:inspection?1.07*scaleY:1.70+max(0,gap-4)*.11,tz+cos(yaw)*wide];
      const look = [tx,overview?.30:portrait?portraitY:inspection?.96*scaleY:1.10+airborne*.58,tz];
      for(let i=0;i<3;i++) {
        this.camera[i] = mix(this.camera[i],ideal[i],overview||inspection?1:.13);
        this.target[i] = mix(this.target[i],look[i],overview||inspection?1:.18);
      }
      const j = this.shake;
      const eye = add(this.camera,[sin(match.frame*2.8)*j,cos(match.frame*2.4)*j,0]);
      const camForward = unit(sub(this.target,eye));
      const camRight = unit(cross(camForward,[0,1,0]));
      const camUp = unit(cross(camRight,camForward));
      const field = [2.57/(width/height),2.57];
      this.view = { eye,camForward,camRight,camUp,field,width,height };
    }
    project(p) {
      const { eye,camForward,camRight,camUp,field,width,height } = this.view;
      const q = sub(p,eye);
      const z = dot(q,camForward);
      return [(dot(q,camRight)*field[0]/z*.5 + .5)*width,
        (.5-dot(q,camUp)*field[1]/z*.5)*height, z];
    }
    event(event, strength = 1) {
      if (!['hit','wall','guard','drive','tech','throw'].includes(event.type)) return;
      const paint = { guard: '#b7eaff', drive: '#f9d750', wall: '#ff9b74', tech: '#b8d9fa', throw: '#ffd89b' }[event.type]
        || (event.counter ? '#ff6b98' : '#ffe8ae');
      if (strength > 0) {
        const count = event.strong || event.type === 'drive' ? 26 : 13;
        for (let i=0;i<count;i++) {
          const a = this.random()*TAU, j = this.random()*.065+.023;
          this.particles.push({
            p: [event.x,event.y ?? 1.5,event.z],
            v: [cos(a)*j,sin(a)*j+.033,(this.random()-.5)*.09],
            age: 0, life: 11+this.random()*22, paint, width: .9+this.random()*1.6
          });
        }
        this.flashes.push({ p: [event.x,event.y ?? 1.5,event.z], age: 0, paint, strong: event.strong, strength });
      }
      if (event.type === 'hit' || event.type === 'wall') this.shake = (event.strong ? .062 : .029)*strength;
    }
    draw(gl,buffer,n) {
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      for(let i=0;i<this.attr.length;i++) {
        gl.enableVertexAttribArray(this.attr[i]);
        gl.vertexAttribPointer(this.attr[i],i===2?1:3,gl.FLOAT,false,28,i*12);
      }
      gl.drawArrays(gl.TRIANGLES,0,n/7);
    }
    drawFallback(stage,actors,fog) {
      const ctx = this.fallback;
      if (!ctx) return;
      ctx.clearRect(0,0,this.view.width,this.view.height);
      const faces = [];
      for (const mesh of [stage,actors]) {
        for (let i=0;i<mesh.length;i+=21) {
          const pts = [i,i+7,i+14].map(o => this.project([mesh[o],mesh[o+1],mesh[o+2]]));
          if (pts.some(p => p[2] < .15)) continue;
          const depth = (pts[0][2]+pts[1][2]+pts[2][2])/3;
          const blend = clamp((depth-6)*.026,0,.84);
          const c = [0,1,2].map(j => Math.round(mix(mesh[i+3+j],fog[j],blend)*255));
          faces.push({ pts,depth,color:'rgba('+c.join(',')+','+mesh[i+6]+')' });
        }
      }
      faces.sort((a,b)=>b.depth-a.depth);
      for(const {pts,color} of faces) {
        ctx.beginPath();
        ctx.moveTo(pts[0][0],pts[0][1]); ctx.lineTo(pts[1][0],pts[1][1]); ctx.lineTo(pts[2][0],pts[2][1]);
        ctx.closePath(); ctx.fillStyle=color; ctx.fill();
      }
    }
    drawEffects(match, advance) {
      const ctx = this.ctx;
      if (!ctx) return;
      ctx.clearRect(0,0,this.effects.width,this.effects.height);
      ctx.lineCap = 'round';
      for (const p of this.particles) {
        const a = this.project(p.p);
        const b = this.project(sub(p.p,scale(p.v,2.2)));
        if (a[2] > 0 && b[2] > 0) {
          ctx.strokeStyle = p.paint;
          ctx.globalAlpha = max(0,1-p.age/p.life);
          ctx.lineWidth = p.width;
          ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
        }
        if (advance) {
          p.p = add(p.p,p.v);
          p.v[1] -= .0035;
          p.age++;
        }
      }
      this.particles = this.particles.filter(p=>p.age<p.life);
      for (const f of this.flashes) {
        const [x,y,z] = this.project(f.p);
        if (z > .2) {
          ctx.globalAlpha = max(0,1-f.age/12)*.58*f.strength;
          ctx.strokeStyle = f.paint;
          ctx.lineWidth = f.strong ? 3 : 1.8;
          ctx.beginPath(); ctx.arc(x,y,4+f.age*(f.strong?4.5:2.5),0,TAU); ctx.stroke();
          ctx.fillStyle = f.paint;
          ctx.globalAlpha *= .56;
          ctx.beginPath(); ctx.arc(x,y,max(0,11-f.age),0,TAU); ctx.fill();
        }
        if (advance) f.age++;
      }
      this.flashes = this.flashes.filter(f=>f.age<12);
      ctx.globalAlpha = 1;
      if (match.training.boxes) this.debugBoxes(ctx,match);
    }
    debugBoxes(ctx, match) {
      const outline = (poly, tint) => {
        const pts = poly.map(p=>this.project(p));
        ctx.beginPath(); ctx.moveTo(pts[0][0],pts[0][1]);
        for(const p of pts.slice(1)) ctx.lineTo(p[0],p[1]);
        ctx.closePath(); ctx.fillStyle=tint+'2e'; ctx.strokeStyle=tint; ctx.lineWidth=1.25; ctx.fill(); ctx.stroke();
      };
      for(const f of match.fighters) {
        const [cx,,cz] = this.view.camRight;
        const y = f.height+.12, h = f.down ? .48 : f.state==='crouch' ? 1.31 : 1.94;
        outline([[f.x-cx*.31,y,f.z-cz*.31],[f.x+cx*.31,y,f.z+cz*.31],
          [f.x+cx*.31,y+h,f.z+cz*.31],[f.x-cx*.31,y+h,f.z-cz*.31]],'#80dbff');
        if(f.attack && f.state==='active') {
          const [dx,dz] = f.attack.dir;
          const { range,track,level } = f.attack.move;
          const w = track ? .71 : level === 'T' ? .33 : .39;
          const point = (d,s)=>[f.x+dx*d-dz*s,.055,f.z+dz*d+dx*s];
          outline([point(.22,-w),point(range,-w),point(range,w),point(.22,w)],'#ff7494');
        }
      }
    }
    render(match, { advance = true, overview = false, inspection = false, performing=false } = {}) {
      const { canvas, effects, gl } = this;
      this.inspectionFrame = inspection ? { match,inspection,performing } : null;
      const width = max(2,Math.round(canvas.clientWidth*min(1.5,devicePixelRatio || 1)));
      const height = max(2,Math.round(canvas.clientHeight*min(1.5,devicePixelRatio || 1)));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width; canvas.height = height;
        if(effects) { effects.width = width; effects.height = height; }
      }
      const stage = match.config.stage;
      const fog = rgb(stage === 'ST-02' ? '#bc7b80' : '#617480');
      this.setCamera(match,width,height,overview,inspection);
      const staticData = inspection ? null : this.staticMesh(stage);
      const actors = [], textured = [];
      if (!overview) for (const f of inspection&&inspection!=='selection' ? [match.fighters[0]] : match.fighters) {
        const pos=match.presentationPosition(f);
        const a = f.state === 'down' || f.state === 'ko' ? .67 : .43;
        for(let layer=0;layer<4;layer++) {
          const y=.023+layer*.001;
          const spread=1.21-layer*.13+pos.height*.29;
          const opacity = (.09 + layer*.025) / (1 + pos.height*2.4);
          for(let i=0;i<24;i++) {
            const r=i/24*TAU, n=(i+1)/24*TAU;
            triangle(actors,[pos.x,y,pos.z],[pos.x+cos(r)*a*spread,y,pos.z+sin(r)*.26*spread],
              [pos.x+cos(n)*a*spread,y,pos.z+sin(n)*.26*spread],'#1e1720',true,opacity);
          }
        }
        const selected = f.index ? '#fa6c88' : '#ffcf55';
        if (!inspection) {
          ring(actors,pos.x,pos.z,.37,.023,.029,selected,TAU*.08,TAU*.46,14);
          ring(actors,pos.x,pos.z,.37,.023,.029,selected,TAU*.58,TAU*.96,14);
        }
        const entry=this.modelRenderer?.prepare(f.model);
        if(entry?.ready) textured.push([f,entry]);
        else for(const value of pose(f,match.frame,match.throw,pos)) actors.push(value);
      }
      canvas.dataset.fighterModels = textured.map(([fighter])=>fighter.model.id).join(' ');
      if (gl) {
        gl.viewport(0,0,width,height);
        gl.clearColor(0,0,0,0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
        gl.useProgram(this.program);
        for(const key of ['eye','camRight','camUp','camForward']) gl.uniform3fv(this.uniform[key],this.view[key]);
        gl.uniform2fv(this.uniform.field,this.view.field);
        gl.uniform3fv(this.uniform.fog,fog);
        if(staticData)this.draw(gl,staticData.buffer,staticData.vertices.length);
        if (actors.length) {
          gl.bindBuffer(gl.ARRAY_BUFFER,this.actorBuffer);
          gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(actors),gl.DYNAMIC_DRAW);
          this.draw(gl,this.actorBuffer,actors.length);
        }
        if(textured.length)this.modelRenderer.draw(textured,match,this.view,fog,inspection,performing);
      } else this.drawFallback(staticData?.vertices || [],actors,fog);
      this.drawEffects(match,advance);
      if(advance) this.shake *= .76;
    }
  }
  globalThis.SchoolScene = Scene;
})();
