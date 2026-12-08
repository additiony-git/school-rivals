(() => {
  'use strict';
  const { sin, cos, hypot, min, max, abs } = Math;
  const TAU = Math.PI * 2;
  const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mul = (a,s) => [a[0]*s,a[1]*s,a[2]*s];
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const length = a => hypot(a[0],a[1],a[2]);
  const unit = a => mul(a,1/(length(a)||1));
  const clamp = (n,a,b) => max(a,min(b,n));
  const blend = (a,b,t) => a+(b-a)*t;
  const white = [1,1,1];
  const boneCount = 15, stride = 15;
  const patches = {
    head:[0,0,512,200], torso:[0,200,512,128], sleeve:[0,328,128,128], pants:[128,328,128,128],
    shoe:[256,328,128,96], skin:[384,328,64,96], neck:[448,328,64,96],
    hair:[256,424,128,88], trim:[384,424,128,88], crest:[0,456,72,56], fabric:[72,456,128,56],
    shirtCloth:[200,456,56,56]
  };
  const colors = {
    leather:[.085,.078,.090], silver:[.61,.58,.56], bootSole:[.052,.046,.057],
    whiteSole:[.51,.49,.46], bandHair:[.42,.09,.22]
  };
  const profiles = {
    glasses:{ chest:.97, waist:.94, arms:.90, pants:1.04, skull:1.01, jaw:.86, crest:.97, nose:.031, brow:.006, cheek:.015 },
    judo:{ chest:1.10, waist:1.08, arms:1.13, pants:1.09, skull:1.01, jaw:1.05, crest:.956, nose:.025, brow:.008, cheek:.019 },
    hood:{ chest:1.035, waist:.96, arms:.99, pants:1.14, skull:1.01, jaw:1.03, crest:1.015, nose:.035, brow:.010, cheek:.016 },
    band:{ chest:.96, waist:.875, arms:.86, pants:.84, skull:.98, jaw:.83, crest:.975, nose:.026, brow:.004, cheek:.012 }
  };
  const shoulderY=1.478, elbowY=1.203, wristY=.948, hipY=.905, kneeY=.496, ankleY=.102;
  const row = (p,rx,rz,v) => ({ p,rx,rz,v });

  function connect(mesh,vertices) {
    for(let i=0;i<vertices.length-1;i++)for(let j=0;j<vertices[i].length-1;j++) {
      const a=vertices[i][j],b=vertices[i+1][j],c=vertices[i+1][j+1],d=vertices[i][j+1];
      mesh.push(...a,...b,...c,...a,...c,...d);
    }
  }
  function coords(patch,u,v) {
    if(!patch) return [-1,-1];
    const [x,y,w,h]=patches[patch];
    return [(x+1+(w-2)*u)/512,(y+1+(h-2)*v)/512];
  }
  function loft(mesh, rows, options) {
    const { sides=18, patch, material=0, weights, xAxis=false, tint=white, relief, sculpt, textureAt } = options;
    const points = rows.map((ring,i)=>Array.from({ length:sides+1 },(_,j)=>{
      const u=j/sides, angle=(u-.5)*TAU;
      const x=cos(angle)*ring.rx, z=sin(angle)*ring.rz;
      const offset=relief?.(angle,ring.v,i)||0;
      const pos=add(ring.p,xAxis?[0,x,-z]:[x+offset,0,z]);
      return sculpt?sculpt(pos,angle,ring):pos;
    }));
    const vertices=rows.map((ring,i)=>points[i].map((p,j)=>{
      const prev=points[i][(j+sides-1)%sides], next=points[i][(j+1)%sides];
      const lower=points[max(0,i-1)][j], upper=points[min(rows.length-1,i+1)][j];
      const normal=unit(cross(sub(upper,lower),sub(next,prev)));
      const u=j/sides,v=ring.v??1-i/(rows.length-1);
      const uv=textureAt?textureAt(u,v):coords(patch,u,v);
      return [...p,...normal,...uv,...weights(ring,i,p),material,...tint];
    }));
    connect(mesh,vertices);
  }
  const rigid = i => () => [i,i,0];
  const soft = (lo,hi,joint,width) => ring => [lo,hi,clamp((ring.p[1]-joint+width)/(2*width),0,1)];
  const sphere = (mesh,p,size,config) => {
    const rows=Array.from({ length:9 },(_,i)=>{
      const a=(i/8-.5)*Math.PI, r=max(.005,cos(a));
      return row(add(p,[0,size[1]*sin(a),0]),size[0]*r,size[2]*r,1-i/8);
    });
    loft(mesh,rows,config);
  };
  // Swept sections follow a local surface normal, so locks, seams and metal wire
  // keep their thickness when their paths turn away from the camera.
  function sweep(mesh,sections,options) {
    const {sides=8,tint=white,material=0,patch,weights,normal=[1,0,0]}=options;
    const vertices=sections.map((section,i)=>{
      const p=section.slice(0,3);
      const along=unit(sub(sections[min(i+1,sections.length-1)],sections[max(i-1,0)]));
      const guide=abs(dot(along,normal))>.93?[0,1,0]:normal;
      const across=unit(cross(along,guide));
      const outward=unit(cross(across,along));
      const v=i/(sections.length-1);
      return Array.from({length:sides+1},(_,j)=>{
        const a=j/sides*TAU;
        const n=unit(add(mul(across,cos(a)/max(.0001,section[3])),mul(outward,sin(a)/max(.0001,section[4]))));
        const pos=add(p,add(mul(across,cos(a)*section[3]),mul(outward,sin(a)*section[4])));
        return [...pos,...n,...coords(patch,j/sides,v),...weights({p},i,pos),material,...tint];
      });
    });
    connect(mesh,vertices);
  }
  function wire(mesh,points,radius,options) {
    sweep(mesh,points.map(p=>[...p,radius,radius]),options);
  }
  function patchSurface(mesh,grid,options) {
    const {patch,tint=white,material=0,weights,textureAt}=options;
    const vertices=grid.map((line,i)=>line.map((p,j)=>{
      const side=sub(line[min(line.length-1,j+1)],line[max(0,j-1)]);
      const down=sub(grid[min(grid.length-1,i+1)][j],grid[max(0,i-1)][j]);
      let n=unit(cross(side,down));
      if(n[0]<0)n=mul(n,-1);
      const uv=textureAt?textureAt(p):coords(patch,j/(line.length-1),i/(grid.length-1));
      return [...p,...n,...uv,...weights({p},i,p),material,...tint];
    }));
    connect(mesh,vertices);
  }
  function torso(mesh,model,p) {
    const band=model.look==='band';
    const loose=model.look==='judo';
    const tailored=model.look==='glasses';
    const hem=band?1.00:loose?.894:.916;
    const shirt=[
      [hem,-.013,.143,.172,1],[hem+.016,-.015,.157,.190,.985],[.998,-.013,.153,.184,.89],
      [1.10,-.009,.139,.159,.74],[1.19,-.006,.149,.174,.58],[1.27,.008,.155,.196,.45],
      [1.36,.017,.159,.207,.26],[1.435,.003,.142,.212,.10],
      [1.484,-.004,.124,.184,.06],[1.528,-.013,.102,.115,.027],[1.550,-.015,.065,.072,0]
    ];
    if(band)shirt[2][0]=1.045;
    const torsoWeights=ring=>[0,1,clamp((ring.p[1]-.94)/.18,.35,1)];
    loft(mesh,shirt.map(([y,x,d,w,v])=>row([x,y,0],d*p.chest,w*(y<1.2?p.waist:p.chest),v)),{
      sides:48,patch:'torso',weights:torsoWeights,sculpt:(point,a,ring)=>{
        const pleat=(.003+.005*ring.v)*sin(5*a+.55)*sin(9*a+5*ring.v);
        return [point[0]+(cos(a)>0?.008:0)*sin(a)**2+cos(a)*pleat,
          point[1]-.014*ring.v**7*(.5+.5*cos(3*a)),point[2]+sin(a)*pleat];
      }
    });
    // Blazer crest follows the curved chest. Narrow the shield towards its point.
    function coatSection(y) {
      const i=shirt.findIndex(r=>r[0]>=y), lo=shirt[max(0,i-1)], hi=shirt[i];
      const t=clamp((y-lo[0])/max(.001,hi[0]-lo[0]),0,1);
      return {offset:blend(lo[1],hi[1],t),depth:blend(lo[2],hi[2],t)*p.chest,
        width:blend(lo[3],hi[3],t)*(y<1.2?p.waist:p.chest),v:blend(lo[4],hi[4],t)};
    }
    function chestFront(y,z) {
      const {offset,depth,width}=coatSection(y);
      return offset+depth*Math.sqrt(max(0,1-(z/width)**2))+.012;
    }
    // The lapel rolls out from the chest above the fastening; keep the photograph
    // registered to the underlying coat as the fold changes the surface normal.
    const piping=band||loose?[.16,.14,.12]:tailored?[.32,.29,.30]:[.72,.67,.61];
    for(const side of [-1,1]) {
      const sections=[[1.514,.067,.093],[1.478,.064,.122],[1.445,.060,.136],
        [1.433,.058,.111],[1.422,.056,.131],[1.357,.048,.104],[1.254,.031,.066],[1.174,.019,.022]];
      const lapel=sections.map(([y,inner,outer],i)=>Array.from({length:7},(_,k)=>{
        const t=k/6,z=side*p.chest*blend(inner,outer,t);
        const bulge=.001+(.014*sin(Math.PI*t)+.002*t)*sin(Math.PI*(i+.5)/sections.length);
        return [chestFront(y,z)+bulge,y,z];
      }));
      patchSurface(mesh,lapel,{weights:torsoWeights,textureAt:([,y,z])=>{
        const {width,v}=coatSection(y);
        return coords('torso',.5+Math.asin(clamp(z/width,-1,1))/TAU,v);
      }});
      wire(mesh,lapel.map(line=>line[line.length-1]),band||loose?.0021:.0016,
        {sides:6,tint:piping,weights:torsoWeights});
    }
    // The shirt collar stands up around the neck and turns down in two points.
    // Upper rows clear the neck; lower rows follow the changing slope of the chest.
    const open=band||model.look==='hood';
    for(const side of [-1,1]) {
      const rows=[
        [1.563,open?.040:.020,.060,.048,.007],[1.539,open?.037:.017,.069,.062,.012],
        [1.520,open?.038:.020,.071,.085,.010],[1.499,.040,.062,.114,.005],
        [1.480,.046,.048,.124,.001]
      ];
      const leaf=rows.map(([y,inner,outer,x,roll],i)=>Array.from({length:6},(_,j)=>{
        const t=j/5, z=side*blend(inner,outer,t);
        const seam=i<1?x+(1-t)*.007:chestFront(y,z);
        return [seam+.003+roll*(1-t)+.005*sin(Math.PI*t),y-.014*(1-t)*(1-i/4),z];
      }));
      patchSurface(mesh,leaf,{patch:'shirtCloth',weights:rigid(1)});
    }
    const knotY=open?1.468:1.508, tieTint=band?[.145,.14,.155]:loose?[.74,.53,.19]:[.335,.132,.18];
    const knotGrid=[[0,.014],[-.009,.019],[-.025,.013],[-.040,.008]].map(([dy,width])=>
      Array.from({length:9},(_,j)=>{
        const t=j/8,z=width*(2*t-1),y=knotY+dy;
        return [chestFront(y,z)+.008+.010*sin(Math.PI*t),y,z];
      }));
    patchSurface(mesh,knotGrid,{tint:tieTint,weights:rigid(1)});
    const badgeWidth=loose?.052:.041, badgeHeight=badgeWidth*1.23;
    const badge=Array.from({length:9},(_,i)=>Array.from({length:8},(_,j)=>{
      const v=i/8, y=1.405-v*badgeHeight;
      const z=-.098*p.chest+(.5-j/7)*badgeWidth*(1-.64*max(0,(v-.66)/.34));
      return [chestFront(y,z),y,z];
    }));
    patchSurface(mesh,badge,{patch:'crest',weights:rigid(1)});
    // The pocket welt projects from the lower front.
    for(const sign of [-1,1]) {
      const pocket=[[1.087,.115],[1.085,.139],[1.087,.149]].map(([y,w])=>[chestFront(y,w*sign),y,w*sign]);
      wire(mesh,pocket,.0026,{patch:'fabric',sides:6,weights:torsoWeights});
    }
    loft(mesh,[
      row([-.018,.855,0],.13*p.waist,.156,1),row([-.024,.925,0],.151*p.waist,.184,.45),
      row([-.002,1.011,0],.131*p.waist,.164,0)
    ],{ sides:24,patch:'pants',weights:rigid(0) });
    if(band) {
      loft(mesh,[
        row([-.006,.760,0],.157,.235,1),row([-.006,.767,0],.165,.241,.985),
        row([-.009,.828,0],.160,.216,.65),row([-.005,.915,0],.146,.190,.24),row([-.004,1.022,0],.137,.167,0)
      ],{sides:96,patch:'trim',weights:(ring,i,point)=>[0,point[2]<0?9:12,.39*ring.v*clamp(abs(point[2])/.18,0,1)],
        sculpt:(point,a,ring)=>{
          const pleat=(.001+.012*ring.v)*(cos(a*16)+.38*sin(32*a));
          return add(point,[cos(a)*pleat,.003*cos(16*a)*ring.v,sin(a)*pleat]);
        }});
    }
    if(model.look==='hood') {
      loft(mesh,[
        row([-.11,1.30,0],.045,.129,1),row([-.139,1.365,0],.065,.155,.77),
        row([-.128,1.464,0],.082,.134,.33),row([-.096,1.550,0],.063,.089,.08),row([-.07,1.570,0],.051,.065,0)
      ],{ sides:22,patch:'pants',weights:rigid(1) });
      const chain=Array.from({length:22},(_,i)=>{
        const t=i/21;
        return [.039-.151*t,.992-.074*sin(Math.PI*t)-.020*t,.186+.016*sin(Math.PI*t)];
      });
      wire(mesh,chain,.0024,{sides:7,tint:colors.silver,material:4,weights:rigid(0)});
    }
    if(tailored) {
      loft(mesh,[
        row([-.165,1.016,0],.025,.08,1),row([-.170,1.052,0],.068,.134,.96),
        row([-.181,1.183,0],.091,.140,.58),row([-.181,1.35,0],.087,.133,.24),
        row([-.145,1.443,0],.057,.106,.07),row([-.125,1.471,0],.018,.065,0)
      ],{sides:28,patch:'fabric',material:3,tint:[.68,.67,.72],weights:rigid(1)});
      for(const sign of [-1,1]) {
        const strap=[[.051,1.108,.116],[.119,1.235,.128],[.116,1.375,.144],
          [.069,1.460,.153],[-.008,1.510,.124],[-.092,1.486,.116],[-.155,1.397,.111]];
        sweep(mesh,strap.map(([x,y,z])=>[x,y,sign*z,.014,.005]),{
          sides:10,tint:colors.leather,material:3,weights:rigid(1)});
      }
    }
  }
  function head(mesh,model,p) {
    const base=[
      [1.647,.047,.044,.043,1],[1.657,.043,.066,.059,.959],
      [1.674,.033,.087,.074,.891],[1.695,.030,.092,.086,.806],
      [1.719,.021,.104,.093,.719],[1.743,.02,.108,.097,.630],
      [1.766,.019,.108,.100,.544],[1.786,.013,.103,.103,.468],
      [1.801,.009,.104,.102,.419],[1.822,.007,.103,.102,.344],
      [1.843,.002,.106,.101,.271],[1.863,-.006,.103,.096,.199],
      [1.885,-.014,.092,.087,.129],[1.906,-.025,.069,.069,.065],
      [1.925,-.029,.040,.047,.017],[1.936,-.028,.002,.002,0]
    ];
    const gaussian=(x,center,width)=>Math.exp(-((x-center)**2)/(2*width**2));
    const skull=(v)=>{
      let i=0;
      while(i<base.length-2 && v<base[i+1][4])i++;
      const a=base[i],b=base[i+1],t=clamp((v-a[4])/(b[4]-a[4]),0,1);
      const y=1.648+(blend(a[0],b[0],t)-1.648)*p.crest;
      return row([blend(a[1],b[1],t),y,0],blend(a[2],b[2],t)*p.skull,blend(a[3],b[3],t)*blend(p.skull,p.jaw,v),v);
    };
    function faceSurface(angle,v){
      const ring=skull(v), n=abs(angle), c=cos(angle), s=sin(angle);
      const taper=max(0,c);
      const nasalBridge=p.nose*gaussian(n,0,.155)*(.47*gaussian(v,.475,.091)+gaussian(v,.554,.049));
      const nostril=.007*gaussian(n,.145,.07)*gaussian(v,.557,.03);
      const orbit=-.011*gaussian(n,.40,.17)*gaussian(v,.427,.04);
      const brow=p.brow*gaussian(n,.37,.24)*gaussian(v,.372,.035);
      const cheek=p.cheek*gaussian(n,.57,.21)*gaussian(v,.522,.093);
      const lip=gaussian(n,0,.24)*(.008*gaussian(v,.67,.024)+.009*gaussian(v,.721,.029)-.005*gaussian(v,.692,.013));
      const chin=.012*gaussian(n,0,.29)*gaussian(v,.859,.057);
      // Under the ears the mandible rises towards its hinge; below the occiput it joins the neck.
      const jawLift=.037*(1-max(0,c))**1.3*clamp((v-.71)/.29,0,1);
      return [ring.p[0]+c*ring.rx+taper*(nasalBridge+nostril+orbit+brow+cheek+lip+chin),
        ring.p[1]+jawLift,s*ring.rz];
    }
    const rows=Array.from({length:49},(_,i)=>skull(1-i/48));
    loft(mesh,rows,{sides:72,patch:'head',material:1,weights:rigid(2),
      sculpt:(pos,angle,ring)=>faceSurface(angle,ring.v)});
    loft(mesh,[
      row([-.024,1.500,0],.086,.108,1),row([-.027,1.528,0],.078,.091,.87),
      row([-.021,1.560,0],.070,.072,.67),row([-.013,1.595,0],.061,.065,.50),
      row([-.004,1.635,0],.061,.063,.30),row([.004,1.696,0],.066,.064,0)
    ],{ sides:32,patch:'neck',material:1,weights:soft(1,2,1.60,.055),
      relief:(a,v)=>.0038*gaussian(abs(a),.45+.63*(1-v),.13)*sin(Math.PI*v) });
    const isBand=model.look==='band', blond=model.look==='hood';
    const earY=1.648+.111*p.crest;
    for(const side of [-1,1]) {
      sphere(mesh,[-.014,earY,side*.094*p.skull],[.023,.034,.013],
        { sides:14,patch:'skin',material:1,weights:rigid(2) });
      sphere(mesh,[-.014,earY+.001,side*.105*p.skull],[.012,.018,.0034],
        {sides:12,patch:'skin',tint:[.81,.67,.66],material:1,weights:rigid(2)});
      const helix=Array.from({length:20},(_,j)=>{
        const a=-.24+TAU*.88*j/19;
        return [-.014+.017*cos(a)+.003*sin(a),earY+.025*sin(a),side*(.107*p.skull+.002*sin(a))];
      });
      wire(mesh,helix,.0032,{sides:6,patch:'skin',material:1,weights:rigid(2),normal:[0,0,side]});
      if(blond||isBand) {
        const earring=Array.from({length:19},(_,j)=>{
          const a=j/18*TAU, radius=isBand?.014:.009;
          return [-.011+cos(a)*radius,earY-.038+sin(a)*radius*1.18,side*.107*p.skull];
        });
        wire(mesh,earring,.002,{sides:6,tint:colors.silver,material:4,weights:rigid(2),normal:[0,0,side]});
      }
    }
    if(model.look==='glasses') {
      const frame={sides:7,tint:[.16,.14,.147],material:4,weights:rigid(2)};
      for(const side of [-1,1]) {
        const rim=Array.from({length:35},(_,i)=>{
          const a=i/34*TAU;
          const sample=faceSurface(side*(.408+.300*cos(a)),.425-.067*sin(a));
          return add(sample,[.0048,.0004,side*.0009]);
        });
        wire(mesh,rim,.00165,frame);
        const temple=[rim[0],[.076,earY+.042,side*.087],[.026,earY+.036,side*.104],
          [-.024,earY+.028,side*.101],[-.034,earY+.009,side*.099]];
        wire(mesh,temple,.0019,frame);
      }
      wire(mesh,[[.126,1.648+.151*p.crest,-.012],[.130,1.648+.155*p.crest,0],[.126,1.648+.151*p.crest,.012]],.0018,frame);
    }
    const waved=model.look==='glasses', judo=model.look==='judo';
    // A cut has mass at the roots and lighter ends. The forehead part is offset
    // independently of the crown so the two sides do not read as a symmetric cap.
    const part=blond?-.29:waved?.105:isBand?-.07:.26;
    const hairline=a=>{
      const c=cos(a),front=max(0,c),side=abs(sin(a)),back=max(0,-c);
      const temple=blond?.54:isBand?.62:waved?.62:.58;
      const forehead=blond?.22:isBand?.355:waved?.31:.32;
      return blend(temple,forehead,front**1.32)+back*(isBand?.070:waved?.17:.125)
        -gaussian(a,part,blond?.27:.19)*(blond?.072:.058)
        +.019*sin(5*a+.6)+.013*cos(9*a-.36)+.008*side;
    };
    const scalpPoint=(a,v,t)=>{
      const pos=faceSurface(a,clamp(v,.001,.98)),c=cos(a),s=sin(a);
      const f=clamp(t,0,1),roll=sin(Math.PI*f), emergence=clamp(v/.085,0,1);
      const density=waved?.036:judo?.027:blond?.022:.018;
      const ridges=.0018*cos(a*24+sin(v*9+a)*2.2)+.0013*cos(a*13-4*v);
      const fullness=emergence*(density+.005*sin(3*a+.44)+.0035*cos(7*a)+ridges)*(.38+.62*roll);
      const crown=(waved?.018:judo?.017:blond?.017:.009)*(1-f)
        +emergence*(waved?.027:blond?.030:.021)*Math.exp(-((v-.096)**2)/.016)*(.73+.27*cos(a-part-.46));
      return [pos[0]+c*fullness,pos[1]+crown,pos[2]+s*fullness];
    };
    const cap=Array.from({length:23},(_,i)=>row([0,0,0],0,0,(1-i/22)**1.35));
    loft(mesh,cap,{sides:68,material:2,weights:rigid(2),
      textureAt:(u,t)=>{
        const a=(u-.5)*TAU, flow=2.55*a+.66*t*sin(a-part)+.21*sin(t*TAU+a);
        return coords('hair',.08+.84*t,.49+.39*sin(flow));
      },
      sculpt:(pos,a,r)=>scalpPoint(a,max(.001,r.v*hairline(a)),r.v)
    });
    // A flattened lock with an offset ridge catches a narrow highlight on one edge.
    // The tip stays fine even when it crosses the outline against a bright background.
    function hairLock(curve,rootColor,tipColor,sides=6,texture=false) {
      const vertices=curve.map((s,i)=>{
        const t=i/(curve.length-1), tangent=unit(sub(curve[min(curve.length-1,i+1)],curve[max(0,i-1)]));
        const n=unit([s[5],s[6],s[7]]);
        const ref=abs(dot(n,tangent))>.96?[0,0,1]:n;
        const width=unit(cross(tangent,ref)),out=unit(cross(width,tangent));
        const shade=clamp(.10+1.23*t,0,1);
        return Array.from({length:sides+1},(_,j)=>{
          const ph=TAU*j/sides,cp=cos(ph),sp=sin(ph), ridge=.19*s[3]*max(0,sp);
          const xyz=add(s,add(mul(width,cp*s[3]+ridge),mul(out,sp*s[4])));
          const ns=unit(add(mul(width,cp/max(.0001,s[3])),mul(out,sp/max(.0001,s[4]))));
          const edge=.91+.09*max(0,sp)*(.64+.36*cp);
          const tint=rootColor.map((v,k)=>edge*blend(v,tipColor[k],shade));
          return [...xyz,...ns,...(texture?coords('hair',.14+.71*j/sides,.12+.76*t):[-1,-1]),2,2,0,2,...tint];
        });
      });
      connect(mesh,vertices);
    }
    const darkRoot=waved?[.075,.066,.072]:judo?[.14,.101,.086]:isBand?[.067,.050,.070]:[.37,.277,.192];
    const mids=blond?[[.87,.74,.54],[.77,.61,.42],[.96,.84,.65],[.69,.55,.40]]:
      isBand?[[.125,.089,.112],[.185,.133,.168],[.088,.066,.094],[.236,.176,.207]]:
      waved?[[.153,.129,.136],[.204,.172,.167],[.116,.102,.112],[.250,.205,.195]]:
      [[.25,.185,.144],[.185,.137,.123],[.34,.25,.182],[.165,.129,.124]];
    const noise=n=>{const x=sin(n*87.793+15.173)*5234.762;return x-Math.floor(x)};
    const cutCount=waved?39:blond?40:isBand?33:36;
    function crownLock(a,index,layer,acrossPart=false){
      const c=cos(a),front=max(0,c),side=sin(a),back=max(0,-c);
      const q=noise(index+layer*105),r=noise(index+120+layer*84);
      const sign=a>part?1:-1, wiggle=TAU*r;
      const isWisp=layer===2, outer=layer>0;
      // At the forehead the roots emerge from either side of a shared part.
      const split=max(0,1-abs(a-part)/1.8);
      const roots=blend(a,part+sign*.075,split*(blond?.54:isBand?.42:.48));
      const begin=(outer?.036:.071)+q*.082+back*.035;
      let end=hairline(a)+.025+(outer?.128:.094)*q+(waved?.046:blond?.032:.021)*back;
      if(acrossPart)end=(blond?.413:waved?.426:.451)+.024*(q-.40);
      const rootA=acrossPart?blend(a,part,.47)+sign*.095:roots;
      const tipA=acrossPart?a+sign*(.07+.11*r):a+sign*(q-.40)*.16;
      const broad=(blond?.0041:isBand?.0048:waved?.0056:.0052)*(.79+.43*q);
      const sections=Array.from({length:isWisp?13:16},(_,j)=>{
        const t=j/(isWisp?12:15),bell=sin(Math.PI*t),tip=t*t;
        const wave=sin(t*TAU*(waved?1.22:judo?1.13:blond?.81:.73)+a*1.5+.47*wiggle);
        const bend=(waved?.160:judo?.128:blond?.091:.085)*wave*(.17+.83*t);
        const dir=blend(rootA,tipA,t)+bend+sign*(waved?.17:blond?.20:.15)*bell*(.85+.15*q);
        const v=blend(begin,end,t);
        const pos=scalpPoint(dir,v,v/end),rw=sin(Math.PI*clamp((t+.04)/.69,0,1));
        // The crown lifts out of the part, then turns back towards the temple.
        const lift=(waved?.0065:blond?.008:judo?.005:.003)*rw*(.56+.45*q)*(outer?1:.54);
        const flare=(waved?.015:judo?.012:blond?.012:.007)*(outer?1.08:.54)*
          ((.30+.70*abs(side))*tip*t+bell*(.10+.09*wave));
        const radius=.00015+.0018*bell+flare+(isWisp?.007*tip:0);
        const tipLift=outer?.008*tip*(.40+.60*r)*(1-front):0;
        const width=broad*(isWisp?.20:outer?.58:1)*(.32+.68*sin(Math.PI*clamp(.17+t*.81,0,1))**.8)*(1-t**3*.965);
        return [pos[0]+cos(dir)*radius,pos[1]+lift+tipLift,pos[2]+sin(dir)*radius,
          max(.00020,width),max(.00013,width*(isWisp?.48:.23+.06*r)),cos(dir),.38*(1-t),sin(dir)];
      });
      const col=mids[index%mids.length], tip=col.map(v=>v*(.91+.14*r));
      if(isBand&&layer===1&&abs(side)>.60&&index%4===1)
        hairLock(sections,[.105,.049,.077],[.49,.10,.24]);
      else if(layer===0&&index%3===1)
        hairLock(sections,blond?[.82,.72,.66]:[.76,.75,.79],blond?[1.13,1.07,.98]:[.97,.94,.96],6,true);
      else hairLock(sections,darkRoot,tip,isWisp?4:6);
    }
    for(let i=0;i<cutCount;i++) {
      const a=(i+noise(i)*.41)/cutCount*TAU-Math.PI;
      crownLock(a,i,0);
    }
    for(let i=0;i<cutCount-8;i++) {
      const a=(i+.38+noise(i+41)*.36)/(cutCount-8)*TAU-Math.PI;
      crownLock(a,i+14,1);
    }
    // Separate face-framing curls are longer than the compact underlying hairline.
    const fringe=blond?[-.85,-.57,-.31,-.11,.17,.44,.72,.93]:
      isBand?[-.87,-.61,-.41,-.14,.12,.34,.62,.92]:[-.98,-.67,-.41,-.14,.18,.46,.79,1.03];
    fringe.forEach((a,i)=>crownLock(a,60+i,1,true));
    for(let i=0;i<(waved?29:blond?27:isBand?15:20);i++) {
      const spread=waved?29:blond?27:isBand?15:20;
      crownLock((i+.18)/spread*TAU-Math.PI,i+73,2);
    }
    // Wisps turning across the crown break the round outline at the part.
    const crestWisps=waved?14:blond?17:isBand?6:11;
    for(let i=0;i<crestWisps;i++) {
      const q=noise(i+244),r=noise(i+280),side=i%2?1:-1;
      const a=side*(.34+1.84*q)+part;
      const sections=Array.from({length:14},(_,j)=>{
        const t=j/13,arch=sin(t*Math.PI);
        const dir=a+side*(t-.52)*(.47+.37*q);
        const v=.086-.059*arch+.085*t+.038*r*t;
        const s=scalpPoint(dir,v,v/hairline(dir));
        const flare=(.002+.009*q)*arch+.005*t*t;
        const w=(blond?.0011:waved?.0012:.0009)*(.44+.56*arch)*(1-.91*t**3);
        return [s[0]+cos(dir)*flare,s[1]+arch*(.003+.010*r),
          s[2]+sin(dir)*flare,w,w*.41,cos(dir),.82,sin(dir)];
      });
      hairLock(sections,darkRoot,mids[i%4],5);
    }
    if(isBand) {
      // Two ties gather the side sections behind the ears. The fine loops and ends
      // separate past each tie, revealing the magenta dye through the dark outer hair.
      for(const side of [-1,1]) {
        const tie=[-.073,1.839,side*.095];
        const band=Array.from({length:17},(_,i)=>{
          const a=TAU*i/16;
          return [tie[0]+cos(a)*.016,tie[1]+sin(a)*.013,tie[2]+side*.002*cos(a)];
        });
        wire(mesh,band,.0036,{sides:6,tint:[.25,.047,.115],material:2,weights:rigid(2),normal:[0,0,side]});
        const strands=18;
        for(let i=0;i<strands;i++) {
          const a=i*TAU/strands,q=noise(i+20),r=noise(i+54);
          const pink=i%5===0||i===8||i===13;
          const sections=Array.from({length:17},(_,j)=>{
            const t=j/16,bell=sin(Math.PI*t),loose=sin(Math.PI*min(1,t*1.6));
            const loop=a+.91*t+.24*sin(t*TAU+q*TAU);
            const span=(.010+loose*.029+bell*.014)*(1-t*.34);
            const x=tie[0]-.088*t-.025*loose+cos(loop)*span+.025*cos(a*.9)*t*t;
            const y=tie[1]+.028*loose-(.172+.096*q)*t*t+sin(loop)*span;
            const z=tie[2]+side*(.026*t+.028*loose+(.042*sin(a*1.62)+.009*r)*t*t+.016*sin(loop)*bell);
            const w=(.007+.006*q)*(.64+.36*bell)*(1-t**2*.963);
            return [x,y,z,w,w*.44,.3,.21,side];
          });
          hairLock(sections,pink?[.22,.041,.112]:darkRoot,pink?[.57,.072,.259]:mids[i%4]);
        }
        // Several shorter wisps curl upward and sideways around the knots.
        for(let i=0;i<8;i++){
          const q=noise(i+80),r=noise(i+118),pink=i%3===0;
          const sections=Array.from({length:14},(_,j)=>{
            const t=j/13,curl=sin(t*Math.PI*1.24+r);
            const w=(.004+.0025*q)*(1-t*.97);
            return [tie[0]+.018*cos(i)-(.038+.038*q)*t,
              tie[1]+(.038+.020*q)*sin(t*Math.PI)-(.022+.021*r)*t*t,
              tie[2]+side*((.035+.032*r)*t+.021*curl*sin(Math.PI*t)),
              w,w*.43,.38,.1,side];
          });
          hairLock(sections,pink?[.17,.035,.094]:darkRoot,pink?[.64,.093,.30]:mids[i%4],5);
        }
        for(let i=0;i<4;i++){
          const q=i/3,sections=Array.from({length:15},(_,j)=>{
            const t=j/14,w=(.0033+.0016*q)*(.7+.3*sin(Math.PI*t))*(1-.95*t*t);
            return [blend(.069,-.005,t)+.020*sin(t*TAU+q),1.844-(.174+.049*q)*t,
              side*(.076+.038*sin(t*Math.PI*.81)+.012*q),w,w*.47,.6,.12,side];
          });
          hairLock(sections,darkRoot,i===2?[.47,.069,.202]:mids[i%4],6);
        }
      }
      loft(mesh,[
        row([-.011,1.565,0],.071,.074,1),row([-.014,1.569,0],.076,.078,.86),
        row([-.011,1.594,0],.076,.078,.13),row([-.008,1.6,0],.073,.075,0)
      ],{ tint:colors.leather,material:3,weights:soft(1,2,1.60,.055) });
      for(let i=-2;i<=2;i++) {
        const a=i*.36;
        sphere(mesh,[-.011+cos(a)*.077,1.583,sin(a)*.077],[.0045,.005,.005],
          {sides:6,tint:colors.silver,material:4,weights:soft(1,2,1.60,.055)});
      }
    }
    if(model.look==='glasses'||isBand) {
      const arch=Array.from({length:27},(_,i)=>{
        const a=blend(.60,TAU-.60,i/26);
        const front=max(0,cos(a));
        return [.109*cos(a)+.059*front,1.492+.063*(1-cos(a))*.5-.013*front,
          (.111+.030*front)*sin(a),.011,.007];
      });
      sweep(mesh,arch,{sides:10,tint:colors.leather,material:3,weights:rigid(1),normal:[0,1,0]});
      for(const side of [-1,1]) {
        const center=[isBand?.143:.147,1.455,side*.101], normal=unit([.72,.36,side*.53]);
        const across=unit(cross(normal,[0,1,0])), vertical=unit(cross(across,normal));
        const locate=(d,y,z)=>add(center,add(mul(normal,d),add(mul(vertical,y),mul(across,z))));
        const cup=[[-.022,.025,.029],[-.017,.040,.047],[-.011,.044,.051],
          [.004,.046,.052],[.015,.043,.050],[.020,.038,.045],[.023,.007,.011]];
        const rings=cup.map(([d,w,h],i)=>row([0,d,0],w,h,1-i/(cup.length-1)));
        loft(mesh,rings,{sides:28,tint:colors.leather,material:3,weights:rigid(1),
          sculpt:(pos,a,r)=>locate(r.p[1],cos(a)*r.rz,sin(a)*r.rx)});
        const rim=Array.from({length:33},(_,i)=>locate(.020,cos(i/32*TAU)*.043,sin(i/32*TAU)*.036));
        wire(mesh,rim,.0028,{sides:6,tint:[.53,.50,.49],material:4,weights:rigid(1),normal});
      }
    }
  }
  function limbs(mesh,model,p) {
    const band=model.look==='band';
    for(const side of [-1,1]) {
      const arm=side===-1?3:6, leg=side===-1?9:12;
      const z=side*.178;
      const sleeve=[
        [wristY-.004,.031,.038,1],[wristY+.019,.044,.049,.96],[1.023,.046,.053,.84],
        [1.103,.050,.058,.69],[1.163,.051,.059,.56],[elbowY,.057,.061,.47],
        [1.253,.065,.067,.37],[1.317,.074,.078,.26],[1.405,.078,.083,.14],
        [1.46,.061,.070,.05],[shoulderY+.019,.019,.030,0]
      ];
      loft(mesh,sleeve.map(([y,d,w,v])=>row([0,y,z],d*p.arms,w*p.arms,v)),{
        sides:24,patch:'sleeve',weights:ring=>{
          if(ring.p[1]>1.401)return [arm,1,clamp((ring.p[1]-1.401)/.114,0,.80)];
          return soft(arm+1,arm,elbowY,.064)(ring);
        },sculpt:(pos,a,ring)=>{
          const crease=.0033*sin(10*a+ring.v*14)*sin(11*ring.v);
          return add(pos,[cos(a)*crease,0,sin(a)*crease]);
        }
      });
      const cuffColor=model.look==='hood'?colors.leather:[.79,.77,.73];
      loft(mesh,[row([0,wristY-.010,z],.037*p.arms,.041*p.arms,1),
        row([0,wristY+.009,z],.040*p.arms,.043*p.arms,0)],
        {sides:16,tint:cuffColor,weights:rigid(arm+1)});
      loft(mesh,[
        row([-.002,wristY-.090,z],.015,.032,1),row([-.003,wristY-.082,z],.023,.044,.84),
        row([-.005,wristY-.060,z],.026,.043,.62),row([-.002,wristY-.030,z],.023,.033,.37),
        row([-.004,wristY-.001,z],.022,.029,.16),row([-.004,wristY+.017,z],.024,.026,0)
      ],{ sides:24,patch:'skin',material:1,weights:rigid(arm+2),
        relief:(angle,v)=>cos(angle)*.003*cos(12*sin(angle))*sin(v*Math.PI) });
      for(let digit=0;digit<4;digit++) {
        const rowZ=z+side*(.0307-digit*.0202);
        const y=wristY-.073+(digit===3?.008:abs(digit-1)*.002);
        const t=1-digit*.048;
        const knuckle=[
          [-.014,y+.009,rowZ,.0102,.012],[-.012,y-.013*t,rowZ,.0106,.013],
          [-.001,y-.022*t,rowZ,.0105,.011],[.018,y-.022*t,rowZ,.0107,.011],
          [.026,y-.009*t,rowZ,.0092,.009],[.020,y+.003,rowZ,.008,.006]
        ];
        sweep(mesh,knuckle,{sides:10,patch:'skin',material:1,normal:[0,0,side],weights:rigid(arm+2)});
      }
      sweep(mesh,[
        [.005,wristY-.013,z+side*.014,.012,.010],[.013,wristY-.035,z+side*.031,.017,.015],
        [.023,wristY-.053,z+side*.032,.014,.014],[.028,wristY-.064,z+side*.015,.013,.012],
        [.025,wristY-.071,z+side*.002,.009,.008]
      ],{sides:12,patch:'skin',material:1,normal:[1,0,0],weights:rigid(arm+2)});

      const pz=side*.091;
      const trouser=band?[
        [ankleY,.044,.044,1],[.180,.048,.045,.92],[.270,.059,.057,.78],
        [.360,.069,.065,.65],[.431,.059,.057,.57],[kneeY,.062,.061,.5],
        [.555,.069,.067,.42],[.660,.081,.079,.31],[.769,.097,.088,.19],
        [.870,.102,.094,.08],[.958,.080,.080,0]
      ]:[
        [.085,.052,.055,1],[.096,.062,.073,.987],[.119,.071,.077,.968],
        [.144,.066,.070,.94],[.158,.064,.069,.92],[.176,.072,.073,.894],[.198,.065,.069,.866],
        [.273,.068,.072,.78],[.349,.073,.075,.68],[.434,.073,.076,.55],
        [.472,.082,.079,.516],[kneeY,.074,.072,.49],[.518,.080,.078,.46],[.552,.077,.078,.42],
        [.636,.089,.089,.31],[.736,.101,.094,.19],[.830,.108,.100,.095],[.895,.104,.093,.025],[.958,.069,.074,0]
      ];
      const legWidth=band?1:model.look==='hood'?1.17:1.11;
      loft(mesh,trouser.map(([y,d,w,v])=>row([0,y,pz],d*p.pants,w*p.pants*blend(1,legWidth,v),v)),{
        sides:22,patch:'pants',weights:ring=>{
          if(ring.p[1]>.833)return [leg,0,clamp((ring.p[1]-.833)/.14,0,.85)];
          return soft(leg+1,leg,kneeY,.084)(ring);
        },sculpt:(pos,a,ring)=>{
          const v=ring.v;
          const crease=band?0:.0038*sin(4*a+v*18)+.0024*cos(3*a-2*v);
          return add(pos,[cos(a)*crease-(band?.008:.001)*sin(v*Math.PI),0,sin(a)*crease]);
        }
      });
      if(band) {
        if(side===1) {
          loft(mesh,[row([-.003,.649,pz],.081*p.pants,.080*p.pants,1),row([-.003,.670,pz],.085*p.pants,.082*p.pants,0)],
            {sides:26,tint:colors.leather,material:3,weights:rigid(leg)});
        }
        loft(mesh,[
          row([.001,.094,pz],.061,.061,1),row([-.006,.130,pz],.067,.069,.84),
          row([-.003,.209,pz],.063,.069,.63),row([.002,.298,pz],.063,.067,.25),row([.003,.329,pz],.070,.070,0)
        ],{ sides:22,patch:'shoe',material:3,weights:rigid(leg+1) });
        for(const y of [.191,.272,.322]) {
          const radius=y===.322?.072:.069;
          loft(mesh,[row([-.003,y-.009,pz],radius,radius*1.01,1),row([-.003,y+.009,pz],radius,radius*1.01,0)],
            {sides:22,tint:colors.leather,material:3,weights:rigid(leg+1)});
          const outer=pz+side*radius*1.015;
          wire(mesh,[[-.020,y-.009,outer],[.008,y-.009,outer],[.008,y+.009,outer],[-.020,y+.009,outer],[-.020,y-.009,outer]],
            .0023,{sides:5,normal:[0,0,side],tint:colors.silver,material:4,weights:rigid(leg+1)});
        }
      }
      const shoe=[
        [-.091,.054,.006,.012],[-.075,.062,.035,.053],[-.043,.070,.050,.063],
        [0,.070,.057,.063],[.048,.056,.045,.073],[.109,.046,.033,.077],
        [.169,.041,.024,.070],[.200,.041,.021,.053],[.219,.038,.003,.014]
      ];
      loft(mesh,shoe.map(([x,y,h,w])=>row([x,y,pz],h,w*(band?.91:1),undefined)),{
        sides:24,patch:'shoe',material:3,xAxis:true,weights:rigid(leg+2)
      });
      loft(mesh,shoe.map(([x,,h,w])=>row([x,.025,pz],band?.024:.016,w*.98,h)),{
        sides:18,tint:band?colors.bootSole:colors.whiteSole,material:3,xAxis:true,weights:rigid(leg+2)
      });
      for(let lace=0;lace<4;lace++) {
        const x=.016+lace*.023, height=.128-lace*.009, width=.028+lace*.003;
        const tint=band?[.16,.15,.155]:[.71,.69,.66];
        for(const dir of [-1,1]) {
          wire(mesh,[[x,height-.017,pz-dir*width],[x+.010,height,pz],[x+.021,height-.022,pz+dir*width]],.0023,
            {sides:6,tint,weights:rigid(leg+2),normal:[0,1,0]});
        }
      }
    }
  }
  function geometry(model) {
    const m=[], p=profiles[model.look];
    torso(m,model,p);
    const headStart=m.length;
    head(m,model,p);
    const seat=model.look==='glasses'?.021:model.look==='hood'?.022:.012;
    for(let i=headStart;i<m.length;i+=stride) {
      const weight=m[i+10], headInfluence=(m[i+8]===2?1-weight:0)+(m[i+9]===2?weight:0);
      m[i+1]-=seat*headInfluence;
    }
    limbs(m,model,p);
    return new Float32Array(m);
  }

  function matrix(x,y,z,offset) {
    return [x[0],x[1],x[2],0,y[0],y[1],y[2],0,z[0],z[1],z[2],0,offset[0],offset[1],offset[2],1];
  }
  function point(m,p) {
    return [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],
      m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];
  }
  function poseBone(bind,at,axis,aim,lengthScale=1) {
    const up=unit(axis);
    let lateral=sub(aim,mul(up,dot(aim,up)));
    if(length(lateral)<.001) {
      const reference=abs(up[0])<.80?[1,0,0]:[0,0,1];
      lateral=sub(reference,mul(up,dot(reference,up)));
    }
    lateral=unit(lateral);
    const forward=unit(cross(up,lateral));
    const y=mul(up,lengthScale);
    const offset=sub(at,add(add(mul(forward,bind[0]),mul(y,bind[1])),mul(lateral,bind[2])));
    return matrix(forward,y,lateral,offset);
  }
  function boneBetween(rest,top,bottom,aim,restLength) {
    const axis=sub(top,bottom);
    return poseBone(rest,top,axis,aim,length(axis)/restLength);
  }
  function flex(origin,goal,hint,a,b) {
    const delta=sub(goal,origin), raw=length(delta);
    const axis=raw>.0001?mul(delta,1/raw):[0,-1,0];
    const distance=clamp(raw,abs(a-b)+.008,a+b-.002);
    const edge=(a*a-b*b+distance*distance)/(2*distance);
    let pole=sub(hint,origin);
    pole=sub(pole,mul(axis,dot(pole,axis)));
    if(length(pole)<.001) {
      const fallback=abs(axis[0])<.75?[1,0,0]:[0,0,1];
      pole=sub(fallback,mul(axis,dot(fallback,axis)));
    }
    const height=Math.sqrt(max(0,a*a-edge*edge));
    return [add(add(origin,mul(axis,edge)),mul(unit(pole),height)),add(origin,mul(axis,distance))];
  }
  function ease(from,to,x) {
    const t=clamp((x-from)/(to-from),0,1);
    return t*t*(3-2*t);
  }
  const lateralAt = yaw => [-sin(yaw),0,cos(yaw)];
  const stances = {
    glasses: { low:.072, blade:.53, guard:.018, reach:.27, step:.203, width:.079, tempo:.108 },
    judo:    { low:.139, blade:.21, guard:-.105, reach:.33, step:.210, width:.115, tempo:.079 },
    hood:    { low:.112, blade:.41, guard:.069, reach:.23, step:.238, width:.084, tempo:.127 },
    band:    { low:.066, blade:.62, guard:.044, reach:.30, step:.193, width:.077, tempo:.148 }
  };
  // Columns are clip time, weight transfer, level change, axial turn, reach, chamber, and arc.
  // First contact lands at .5, the last active tick at .58, recovery ends at 1.
  const restKey = t => [t,0,0,0,0,0,0];
  const clips = {
    jab: [restKey(0),[.19,-.018,.009,-.065,-.05,.13,0],[.38,.058,.014,.18,.48,.07,0],
      [.50,.105,.015,.35,1,0,0],[.57,.103,.014,.34,.98,0,0],[.75,.035,.009,.12,.31,0,0],restKey(1)],
    cross: [restKey(0),[.23,-.046,.034,-.24,-.13,.35,-.08],[.37,.035,.022,.20,.34,.20,-.06],
      [.50,.145,.003,.80,1,0,.05],[.60,.137,.005,.81,.93,0,.08],[.81,.036,.017,.19,.22,.1,.04],restKey(1)],
    hook: [restKey(0),[.22,-.073,.037,-.32,-.12,.42,.70],[.38,.009,.029,.16,.28,.56,1],
      [.50,.125,.022,.88,.94,.12,.22],[.58,.125,.022,.98,.95,.05,-.53],[.79,.023,.026,.29,.15,.08,-.38],restKey(1)],
    body: [restKey(0),[.22,-.022,.073,-.21,-.09,.32,-.05],[.40,.045,.140,.15,.42,.19,-.03],
      [.50,.12,.135,.49,1,0,0],[.60,.116,.13,.52,.96,0,.03],[.83,.025,.045,.095,.13,.06,0],restKey(1)],
    lift: [restKey(0),[.23,-.052,.162,-.34,-.13,.67,-.23],[.37,-.023,.180,-.15,.19,.76,-.16],
      [.50,.118,-.032,.65,1,.11,.55],[.59,.123,-.05,.73,.94,.03,.83],[.81,.032,.026,.23,.20,.18,.16],restKey(1)],
    kick: [restKey(0),[.15,-.025,.025,-.12,0,.14,0],[.36,.018,.020,.11,.15,1,0],
      [.50,.082,.002,.46,1,.24,.03],[.57,.084,.005,.48,.98,.18,.03],[.74,.026,.021,.18,.19,.82,0],
      [.91,-.003,.032,.025,0,.12,0],restKey(1)],
    round: [restKey(0),[.18,-.049,.050,-.46,-.03,.18,.15],[.36,.005,.020,-.05,.22,.96,.90],
      [.50,.104,.012,1.12,1,.16,.17],[.58,.108,.015,1.24,.96,.10,-.36],
      [.77,.040,.035,.53,.24,.72,-.46],[.92,-.002,.03,.07,0,.13,-.05],restKey(1)],
    sweep: [restKey(0),[.22,-.042,.156,-.38,-.03,.22,.23],[.37,-.024,.226,-.09,.31,.51,.86],
      [.50,.070,.195,.78,.99,.14,.14],[.59,.078,.20,.91,.96,.08,-.67],
      [.79,.016,.151,.34,.21,.38,-.41],restKey(1)],
    grab: [restKey(0),[.21,-.021,.037,-.13,-.12,.15,.12],[.39,.045,.062,.14,.50,.10,.24],
      [.50,.131,.078,.37,1,0,.08],[.59,.127,.077,.41,.95,.05,-.05],[.79,.024,.062,.16,.26,.19,-.13],restKey(1)],
    drive: [restKey(0),[.16,-.069,.082,-.44,-.14,.47,-.32],[.34,-.038,.106,-.29,.10,.55,-.41],
      [.44,.074,.043,.40,.53,.16,-.14],[.50,.177,-.016,.97,1,0,.23],[.58,.18,-.018,1.03,.99,0,.34],
      [.75,.077,.031,.51,.43,.07,.21],[.91,.012,.022,.08,.06,0,.025],restKey(1)]
  };
  const resting = [0,0,0,0,0,0];
  function sampleClip(keys,time) {
    let i=0;
    while(i<keys.length-2 && time>keys[i+1][0])i++;
    const a=keys[i], b=keys[i+1], before=keys[max(0,i-1)], after=keys[min(keys.length-1,i+2)];
    const dt=b[0]-a[0], t=clamp((time-a[0])/dt,0,1), t2=t*t, t3=t2*t;
    return resting.map((_,j)=>{
      const c=j+1, d=b[c]-a[c];
      const m0=(a[c]-before[c])*d>0 ? (b[c]-before[c])*dt/(b[0]-before[0]) : 0;
      const m1=d*(after[c]-b[c])>0 ? (after[c]-a[c])*dt/(after[0]-a[0]) : 0;
      return (2*t3-3*t2+1)*a[c]+(t3-2*t2+t)*m0+(3*t2-2*t3)*b[c]+(t3-t2)*m1;
    });
  }
  function cycleFoot(phase,period) {
    const t=phase-Math.floor(phase), contact=.52;
    const span=period*contact;
    if(t<contact)return [span*.5-period*t,0];
    const u=(t-contact)/(1-contact), lift=sin(Math.PI*u);
    // Match backwards velocity at toe-off and heel-strike.
    return [-span*.5+period*(ease(0,1,u)-(1-contact)*u),.102*lift*lift];
  }
  function attackTime(attack) {
    if(!attack)return 0;
    const {age,move}=attack;
    if(age<=move.startup)return .5*age/move.startup;
    const activeAge=age-move.startup;
    if(activeAge<=move.active)return .5+.08*activeAge/move.active;
    return .58+.42*clamp((activeAge-move.active)/move.recovery,0,1);
  }
  const axisY=[0,1,0], axisZ=[0,0,1], zero=[0,0,0];
  const identityFrame=matrix([1,0,0],axisY,axisZ,zero);
  const interpolatePoint=(a,b,t)=>a.map((v,i)=>blend(v,b[i],t));
  function direction(m,p) {
    return [0,1,2].map(i=>m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]);
  }
  function anchoredFrame(nativeFrame,posedFrame,bind,at) {
    const [x,y,z]=[0,1,2].map(i=>direction(posedFrame,[nativeFrame[i],nativeFrame[i+4],nativeFrame[i+8]]));
    const offset=sub(at,add(add(mul(x,bind[0]),mul(y,bind[1])),mul(z,bind[2])));
    return matrix(x,y,z,offset);
  }
  function blendFrame(a,b,t) {
    return poseBone(zero,zero,interpolatePoint(a.slice(4,7),b.slice(4,7),t),
      interpolatePoint(a.slice(8,11),b.slice(8,11),t));
  }
  function transportAxis(vector,from,to) {
    const bend=cross(from,to);
    const alignment=dot(from,to);
    if(alignment<-.999) {
      const turnAxis=unit(cross(from,abs(from[1])<.80?axisY:axisZ));
      return sub(mul(turnAxis,2*dot(turnAxis,vector)),vector);
    }
    const tangent=cross(bend,vector);
    return add(add(vector,tangent),mul(cross(bend,tangent),1/(1+alignment)));
  }

  function roundFootFrame(bind,toe,shin,side) {
    const nativeToe=sub(toe,bind);
    const nativeForward=unit([nativeToe[0],0,nativeToe[2]]);
    const original=matrix(nativeForward,axisY,cross(nativeForward,axisY),zero);
    const forward=unit(shin);
    const contactForward=unit([.76,.48,-side*.28]);
    const instep=[0,.18,-side];
    const contactUp=unit(sub(instep,mul(contactForward,dot(instep,contactForward))));
    const up=transportAxis(contactUp,contactForward,forward);
    const aimed=matrix(forward,up,cross(forward,up),zero);
    return anchoredFrame(original,aimed,zero,zero);
  }
  function kneePlane(origin,ankle,side) {
    const aim=unit(sub(ankle,origin));
    const guardDirection=unit([.36,-.88,side*.22]);
    const lateral=[0,0,side];
    const guardOutward=unit(sub(lateral,mul(guardDirection,dot(lateral,guardDirection))));
    const outward=transportAxis(guardOutward,guardDirection,aim);
    return [outward,mul(unit(cross(outward,aim)),side)];
  }

  function jihoKickTargets(rig,kick) {
    const {bind,guard,soles}=rig, {time,clip,side,extension,chamber,aim,arc,stepDistance}=kick;
    const kicking=side<0?0:1, support=1-kicking, kickingAnkle=11+3*kicking,supportAnkle=11+3*support;
    const stance=point(guard[kickingAnkle],bind[kickingAnkle]);
    const push=ease(.03,.28,time), returnStep=ease(.77,1,time);
    const turn=ease(.17,.48,time)*(1-ease(.63,.92,time));
    const step=min(clip==='round'?.42:.34,max(0,stepDistance-.83)*.60);
    const pivot=add(point(guard[supportAnkle],soles[support].toe),[step*(push-returnStep),0,side*.035*(push-returnStep)]);
    const pivotYaw=side*(clip==='round'?-1.18:clip==='sweep'?-.62:-.27);
    const heelRise=turn*(clip==='round'?.20:.10);
    const turnedSupport=poseBone(zero,zero,[sin(heelRise),cos(heelRise),0],lateralAt(pivotYaw));
    const supportFrame=blendFrame(guard[supportAnkle],turnedSupport,turn);
    const supportGoal=sub(pivot,direction(supportFrame,sub(soles[support].toe,bind[supportAnkle])));
    const stepHeight=.065*(sin(Math.PI*push)**2+sin(Math.PI*returnStep)**2);
    supportGoal[1]=stepHeight-min(...soles[support].supports.map(p=>direction(supportFrame,sub(p,bind[supportAnkle]))[1]));

    const legSwing=max(extension,chamber*.72);
    const toeTilt=clip==='kick'?-.54:-.12;
    const toeYaw=side*(clip==='sweep'?.41:.08)+arc*.30;
    const expectedShin=sub(aim,[.30,aim[1]>.45?.97:.32,side*.22]);
    const turnedStrike=clip==='round'?roundFootFrame(bind[kickingAnkle],soles[kicking].toe,expectedShin,side):
      poseBone(zero,zero,[sin(toeTilt),cos(toeTilt),0],lateralAt(toeYaw));
    const strikeFrame=blendFrame(guard[kickingAnkle],turnedStrike,legSwing);
    const contact=add(soles[kicking].toe,clip==='round'?[-.064,.045,0]:zero);
    const strikeGoal=sub(aim,direction(strikeFrame,sub(contact,bind[kickingAnkle])));
    const raised=add(stance,[clip==='sweep'?.21:.30,clip==='sweep'?.21:clip==='round'?.52:.50,side*(clip==='round'?.35:.12)]);
    const strike=interpolatePoint(interpolatePoint(stance,raised,chamber),strikeGoal,extension);
    const floor=-min(...soles[kicking].supports.map(p=>direction(strikeFrame,sub(p,bind[kickingAnkle]))[1]));
    strike[1]=max(strike[1],floor);
    const goals=[], frames=[];
    goals[kicking]=strike; goals[support]=supportGoal;
    frames[kicking]=strikeFrame; frames[support]=supportFrame;
    return {goals,frames,kicking,support,turn,contact};
  }

  function retargetJiho(rig,template,activity,breath,kick) {
    const {bind,guard,fingers}=rig;
    if(activity===0)return guard.map((m,i)=>m.map((v,k)=>v+(i>=1&&i<=8&&k===13?breath:0)));

    const pose=guard.slice();
    for(let i=0;i<3;i++) {
      const at=interpolatePoint(point(guard[i],bind[i]),point(template[i],bind[i]),activity);
      pose[i]=anchoredFrame(identityFrame,blendFrame(guard[i],template[i],activity),bind[i],at);
    }
    const kickPose=kick?jihoKickTargets(rig,kick):null;
    const sourceJoint=i=>point(guard[i],bind[i]);
    const parentJoint=(parent,i)=>{
      const relief=sub(sourceJoint(i),point(guard[parent],bind[i]));
      return add(point(pose[parent],bind[i]),mul(relief,1-activity));
    };
    const legReach=i=>length(sub(bind[i],bind[i+1]))+length(sub(bind[i+1],bind[i+2]))-.016;
    if(kickPose) {
      const strikingRoot=9+kickPose.kicking*3;
      if(kick.clip!=='round') {
        // A close target requires some room to straighten the knee. Keep the
        // support pivot and sit back slightly instead of compressing the kick.
        const ankle=kickPose.goals[kickPose.kicking];
        const legDistance=length(sub(parentJoint(0,strikingRoot),ankle));
        const desiredReach=legReach(strikingRoot)*(kick.clip==='kick'?.89:.84);
        const retreat=clamp(desiredReach-legDistance,0,.23)*kick.extension**2;
        for(let i=0;i<3;i++)pose[i][12]-=retreat;
      }
      // Constrain the hips by both legs, giving the planted foot priority.
      for(const leg of [kickPose.kicking,kickPose.support]) {
        const root=9+leg*3, ankle=kickPose.goals[leg];
        const offset=sub(parentJoint(0,root),ankle);
        const excess=max(0,length(offset)-legReach(root));
        const shift=mul(unit(offset),-excess*(leg===kickPose.support?1:kick.extension));
        for(let i=0;i<3;i++)for(let j=0;j<3;j++)pose[i][12+j]+=shift[j];
      }
    }

    for(const root of [3,6,9,12]) {
      const arm=root<9, parent=arm?1:0, leg=root===9?0:1;
      const end=root+2, middle=root+1, side=root===3||root===9?-1:1;
      const width=side*(arm?.178:.091);
      const origin=parentJoint(parent,root);
      const templateHinge=[0,arm?elbowY:kneeY,width];
      const templateEnd=[0,arm?wristY:ankleY,width];
      const desiredEnd=point(template[end],templateEnd);
      if(!arm)desiredEnd[1]+=bind[end][1]-ankleY;
      let target=interpolatePoint(sourceJoint(end),desiredEnd,activity);
      let pole=interpolatePoint(sourceJoint(middle),point(template[middle],templateHinge),activity);
      const roundStrike=!arm&&kickPose?.kicking===leg&&kick.clip==='round';
      if(kickPose&&!arm) {
        target=kickPose.goals[leg];
        const raise=kick.chamber*.68+kick.extension*.43;
        const swing=kick.clip==='round'?.40:kick.clip==='sweep'?.28:.13;
        if(leg===kickPose.kicking) {
          const kneeAim=add(origin,[.42,kick.clip==='sweep'?-.10:.20,side*swing]);
          pole=interpolatePoint(pole,kneeAim,raise);
        } else {
          const supportKnee=add(origin,[.47,-.28,side*.22]);
          pole=interpolatePoint(sourceJoint(middle),supportKnee,kickPose.turn);
        }
      }
      const upperLength=length(sub(bind[root],bind[middle])), lowerLength=length(sub(bind[middle],bind[end]));
      let bendPole=()=>pole;
      if(roundStrike) {
        const nativeBend=sub(sourceJoint(middle),sourceJoint(root));
        const nativePlane=kneePlane(sourceJoint(root),sourceJoint(end),side);
        const guardAngle=Math.atan2(dot(nativeBend,nativePlane[1]),dot(nativeBend,nativePlane[0]));
        const sweep=ease(.08,.31,kick.time)*(1-ease(.67,.96,kick.time));
        const bendAngle=blend(guardAngle,.25,sweep);
        // Keep the bend perpendicular to the leg's reach. A fixed knee
        // target can cross that line and abruptly flip the knee on recovery.
        bendPole=goal=>{
          const [outward,up]=kneePlane(origin,goal,side);
          return add(origin,add(mul(outward,cos(bendAngle)),mul(up,sin(bendAngle))));
        };
      }
      let [hinge,tip]=flex(origin,target,bendPole(target),upperLength,lowerLength);
      let footFrame=kickPose&&!arm?kickPose.frames[leg]:null;
      if(roundStrike) {
        // Solve to the instep as an extension of the shin. The real shin
        // retains its FBX length, with the pointed foot continuing its line.
        const roll=ease(.32,.49,kick.time)*(1-ease(.58,.665,kick.time));
        const instep=sub(kickPose.contact,bind[end]);
        const toe=sub(rig.soles[leg].toe,bind[end]);
        const toeAxis=unit([toe[0],0,toe[2]]);
        const toeReach=dot(instep,toeAxis);
        const across=sub(instep,mul(toeAxis,toeReach));
        const priorOffset=direction(footFrame,instep);
        const along=roll*kick.extension;
        for(let pass=0;pass<2;pass++) {
          const aligned=roundFootFrame(bind[end],rig.soles[leg].toe,sub(tip,hinge),side);
          const strikeTarget=add(target,mul(sub(priorOffset,direction(aligned,across)),along));
          let extendedTip;
          [hinge,extendedTip]=flex(origin,strikeTarget,bendPole(strikeTarget),upperLength,lowerLength+toeReach*along);
          tip=add(hinge,mul(unit(sub(extendedTip,hinge)),lowerLength));
        }
        footFrame=blendFrame(footFrame,roundFootFrame(bind[end],rig.soles[leg].toe,sub(tip,hinge),side),roll);
      }
      const chain=[origin,hinge,tip];
      for(let segment=0;segment<2;segment++) {
        const i=root+segment, at=chain[segment];
        const nativeFrame=poseBone(zero,zero,sub(bind[i],bind[i+1]),axisZ);
        const steer=interpolatePoint(direction(guard[i],nativeFrame.slice(8,11)),template[i].slice(8,11),activity);
        const aimed=poseBone(zero,zero,sub(at,chain[segment+1]),steer);
        pose[i]=anchoredFrame(nativeFrame,aimed,bind[i],at);
      }
      const nativeUp=arm?sub(bind[end],fingers[side<0?0:1]):axisY;
      const nativeFrame=poseBone(zero,zero,nativeUp,axisZ);
      const endFrame=footFrame??blendFrame(guard[end],
        anchoredFrame(nativeFrame,template[end],zero,zero),activity);
      pose[end]=anchoredFrame(identityFrame,endFrame,bind[end],tip);
    }
    return pose;
  }

  function joints(f, match, preview=false) {
    const style=stances[f.model.look], sY=f.model.size[0], sXZ=f.model.size[1];
    const nativeRig=importedSource(f.model)?.rig;
    const studioWeight=Number(preview);
    if(nativeRig)preview=false;
    const studioBlend=(fighting,standing)=>blend(fighting,standing,Number(preview));
    const clock=match.clock??match.frame??0;
    const time=clock+(match.phase==='round-end'||match.phase==='match-end'?match.phaseTicks||0:0);
    const period=f.model.look==='judo'?1.04:1.13;
    const tWalk=(f.walk||0)/sXZ/period;
    const travel=f.locomotion;
    const walking=f.state==='move'||f.state==='side';
    const walkWeight=preview?0:travel?ease(0,5,clock-travel.start+1)*(1-ease(0,6,clock-travel.tick)):Number(walking);
    const stepForward=travel?.forward??(f.held?.relative||0);
    const stepSide=travel?.side??(f.state==='side'?1:0);
    const pace=sin(TAU*tWalk)*walkWeight, shuffle=cos(TAU*tWalk)*walkWeight;
    const breath=preview?0:sin(time*style.tempo+f.index)*.008;
    const attack=preview?null:f.attack, move=attack?.move;
    const clip=move?.command==='b+2'?'hook':move?.animation;
    const motionTime=attackTime(attack);
    const [weight,level,turn,reach,chamber,arc]=clips[clip]?sampleClip(clips[clip],motionTime):resting;
    const frontSweep=nativeRig&&clip==='sweep'&&move?.command.endsWith('3');
    const strikeSide=clip==='jab'||clip==='body'||clip==='kick'||frontSweep||move?.tech===1?-1:1;
    const rotationSign=-strikeSide;
    const kick=clip==='kick'||clip==='round'||clip==='sweep';
    const thrower=!preview&&match.throw?.f===f, thrown=!preview&&match.throw?.target===f;
    const grapple=thrower||thrown?ease(0,1,1-(match.throw.until-clock)/18):0;
    const target=match.fighters?.[1-f.index];
    const origin=match.presentationPosition?.(f)||f;
    const other=target&&(match.presentationPosition?.(target)||target);
    const distance=other?hypot(origin.x-other.x,origin.z-other.z):1.05;
    const contactSpace=distance/sXZ;
    const contactHeight=(target?.model.size[0]||1)/sY;
    const [fx,fz]=f.facing;
    const contact=attack?.contact||(move&&target&&match.contactPoint?.(f,target,move,!!target.guard));
    const defaultY=clip==='sweep'?.31:clip==='kick'?1.0:clip==='round'?1.42:clip==='body'?1.13:move?.level==='H'?1.59:1.32;
    const localPoint=p=>{
      const dx=p.x-origin.x, dz=p.z-origin.z;
      return [(dx*fx+dz*fz)/sXZ,(p.y-origin.height)/sY,(-dx*fz+dz*fx)/sXZ];
    };
    const surface=contact?localPoint(contact):[contactSpace-.15,defaultY*contactHeight,0];
    const aim=[
      clamp(surface[0],.07,(move?.range||1.25)/sXZ),
      clamp(surface[1],.10,1.98),clamp(surface[2],-.52,.52)
    ];
    const sinceHit=time-(f.lastDamage??-1000);
    const onFloor=!preview&&(f.state==='down'||f.state==='ko');
    const inAir=!preview&&!!f.air;
    const airbornePose=inAir?ease(0,7,time-(f.launchTick??-100)):0;
    const down=onFloor&&f.state==='down'?ease(0,11,38-f.down)*ease(0,18,f.down):0;
    const knockout=onFloor&&f.state==='ko'?ease(0,16,match.phaseTicks||0):0;
    const fall=max(down,knockout);
    const getUp=onFloor&&f.state==='down'?(1-ease(0,18,f.down))*ease(0,6,f.down):0;
    const hit=!preview&&f.state==='hit'?ease(-1,3,sinceHit)*(1-ease(3,25,sinceHit)):0;
    const parry=!preview&&f.state==='guard'?clamp(f.stun/18,0,1):0;
    const guard=preview?0:max(parry,f.guard==='stand'||f.guard==='low'?1:0);
    const crouchRequested=f.state==='crouch'||(f.state==='guard'&&f.guardContact?.level==='L');
    const risingFromHit=f.visualPush?.crouched?1-ease(0,8,time-f.visualPush.tick):0;
    const crouch=preview?0:max(risingFromHit,crouchRequested?ease(0,4,clock-(f.crouchTick??-10)+1):0);
    const incoming=guard&&target?.attack;
    const raisedGuard=incoming&&incoming.move.level!=='L'&&incoming.move.level!=='T'&&f.guard==='stand'&&
      distance<incoming.move.range+.22&&match.contactPoint?.(target,f,incoming.move,true);
    const guardPoint=f.state==='guard'&&f.guardContact?.level!=='L'?f.guardContact?.point:raisedGuard;
    const blockAim=guardPoint?localPoint(guardPoint):null;
    const blockWeight=f.state==='guard'&&f.guardContact?1-ease(3,12,time-f.guardContact.tick):
      incoming?ease(.29,.49,attackTime(incoming)):0;
    const waking=move?.wake ? 1-ease(0,.39,attackTime(attack)) : 0;
    const wakingTilt=nativeRig&&waking?ease(0,18,attack.remainingDown??8)*waking:0;
    const highKick=clip==='round'?1:0;
    const extension=attack?.contact&&move.level!=='T'
      ? max(reach,1-ease(0,move.recovery*.45,attack.age-move.startup-move.active))
      : clamp(reach,0,1);
    const actionWeight=clamp(extension+chamber,0,1);
    const shift=clamp((contactSpace-(kick?1.14:.83))*.42,-.04,.17)*extension;
    const frontCounterLean=nativeRig&&clip==='kick'?.24*extension:0;
    const pitch=studioBlend(.046+weight*.47-hit*.39-parry*.075+crouch*.15+
      grapple*(thrower?.32:-.28)+getUp*.49-highKick*extension*.34-frontCounterLean,.015);
    const leanSide=studioBlend(kick?strikeSide*(.13*chamber+.16*extension):-.025*shuffle,
      f.model.look==='band'?.052:-.017);
    const rise=style.low+crouch*.255+level+getUp*.24+waking*.25+abs(pace)*.016;
    const hipTarget=[
      studioBlend(weight+shift+.014*pace-hit*.074+grapple*(thrower?.035:.105),0),
      studioBlend(1-rise+breath-grapple*(thrower?.15:-.08),.991),
      studioBlend(-strikeSide*(kick?(.070*chamber+.093*extension):.018*extension)+shuffle*.025,f.model.look==='band'?-.030:.006)
    ];
    const roundTurn=nativeRig&&clip==='round'?ease(.23,.5,motionTime)*(1-ease(.59,.86,motionTime))*rotationSign:0;
    const hipYaw=studioBlend(style.blade*.51+turn*.54*rotationSign+pace*.037-grapple*.50+roundTurn*.62,0);
    const spineYaw=studioBlend(style.blade+turn*rotationSign+pace*.078-grapple*.86+roundTurn*.16,0);
    let travelStep=0;
    // Fit the torso over the advancing foot, leaving the arm and leg at their anatomical lengths.
    const kickPitch=-.59, kickYaw=strikeSide*(strikeSide===-1?.045:.35);
    const toeOffset=kick?point(poseBone([0,0,0],[0,0,0],[sin(kickPitch),cos(kickPitch),0],lateralAt(kickYaw)),[.216,.038-ankleY,0]):null;
    if(move&&extension>0) {
      hipTarget[2]+=clamp(aim[2]*.46,-.15,.15)*extension;
      const base=kick?poseBone([0,1,0],hipTarget,[0,1,.24*leanSide],lateralAt(hipYaw)):
        poseBone([0,1,0],hipTarget,[pitch,1,leanSide],lateralAt(spineYaw));
      const anchor=point(base,kick?[0,hipY,strikeSide*.091]:[0,shoulderY,strikeSide*.178]);
      const end=kick?sub(aim,toeOffset):aim;
      const dy=end[1]-anchor[1], dz=end[2]-anchor[2], lengthLimit=kick?.827:.610;
      const span=Math.sqrt(max(.014,lengthLimit*lengthLimit-dy*dy-dz*dz));
      travelStep=clamp(end[0]-anchor[0]-span,0,kick?.78:.79)*extension;
      hipTarget[0]+=travelStep;
    }
    const hip=poseBone([0,1,0],hipTarget,[0,1,.24*leanSide],lateralAt(hipYaw));
    const trunk=poseBone([0,1,0],hipTarget,[pitch,1,leanSide],lateralAt(spineYaw));
    const headAnchor=point(trunk,[.015,1.61,0]);
    const head=poseBone([.012,1.642,0],headAnchor,
      [studioBlend(.04-hit*.29+.09*chamber,-.025),1,studioBlend(.28*leanSide,leanSide)],lateralAt(spineYaw*.18));
    const armBones=[], legBones=[];
    for(const side of [-1,1]) {
      const az=side*.178, pz=side*.091;
      const shoulder=point(trunk,[0,shoulderY,az]);
      const leading=side===-1;
      const activeHand=!kick&&(side===strikeSide||clip==='grab');
      const punching=activeHand?extension:0;
      let handGoal=[
        shoulder[0]+style.reach+(leading?.055:-.035)-guard*.075,
        shoulder[1]+style.guard+(leading?-.065:.015)+guard*.109,
        side*(leading?.142:.128)+hipTarget[2]
      ];
      let elbowAim=[shoulder[0]-.067,shoulder[1]-.42,side*.302+hipTarget[2]];
      if(preview) {
        const coatWidth=profiles[f.model.look].waist;
        const pocket=[.017,1.004+(f.model.look==='band'?.025:0)+side*.008,side*.165*coatWidth];
        const relaxedElbow=[shoulder[0]-.09,shoulder[1]-.26,side*.239];
        handGoal=handGoal.map((v,i)=>studioBlend(v,pocket[i]));
        elbowAim=elbowAim.map((v,i)=>studioBlend(v,relaxedElbow[i]));
      } else {
        const wristTarget=sub(aim,mul(unit(sub(aim,shoulder)),.09));
        if(clip==='grab')wristTarget[2]+=side*.098;
        handGoal=handGoal.map((v,i)=>blend(v,wristTarget[i],punching));
        handGoal[0]-=chamber*(activeHand?.075:0)*(1-punching);
        handGoal[1]-=chamber*(clip==='lift'?.165:.027)*(1-punching);
        if(activeHand) {
          handGoal[2]+=side*arc*(clip==='hook'?.236:.048)*(1-punching);
          elbowAim[2]+=side*arc*(clip==='hook'?.43:.09);
          if(clip==='hook')elbowAim[1]+=.31*actionWeight;
        } else {
          handGoal[1]+=.046*actionWeight;
          handGoal[0]-=.066*actionWeight;
          if(kick)handGoal[2]+=side*(highKick?.21:.10)*actionWeight;
        }
        if(thrower||thrown) {
          handGoal=[shoulder[0]+.30+.11*grapple,shoulder[1]-.062-.05*grapple,side*(.12+.032*grapple)];
        }
        handGoal[0]-=hit*.20+fall*.08;
        handGoal[1]+=.076*hit-.24*fall;
        handGoal[2]+=side*.125*fall;
        if(leading&&blockAim&&blockWeight>0) {
          const wristBlock=[blockAim[0]-.019,blockAim[1]+.033,blockAim[2]-.014];
          handGoal=handGoal.map((v,i)=>blend(v,wristBlock[i],blockWeight));
          elbowAim[0]-=.045*blockWeight;
        }
      }
      const [elbow,wrist]=flex(shoulder,handGoal,elbowAim,.275,.255);
      const armAim=lateralAt(spineYaw*.70);
      const forearm=unit(sub(elbow,wrist));
      const fistToward=punching>0&&clip!=='grab'?unit(sub(wrist,aim)):forearm;
      const fistAxis=forearm.map((v,i)=>blend(v,fistToward[i],punching));
      armBones.push(
        boneBetween([0,shoulderY,az],shoulder,elbow,armAim,shoulderY-elbowY),
        boneBetween([0,elbowY,az],elbow,wrist,armAim,elbowY-wristY),
        poseBone([0,wristY,az],wrist,fistAxis,armAim)
      );
      const pelvis=point(hip,[0,hipY,pz]);
      const [footPath,lift]=cycleFoot(tWalk+(leading?0:.5),period);
      const footTravel=footPath*walkWeight, liftTravel=lift*walkWeight;
      const baseX=leading?style.step:-style.step, strikingLeg=kick&&side===strikeSide;
      const stepIn=(leading&&!kick?max(0,weight+shift)*.64:0)+travelStep*(leading&&!kick?.94:kick?.73:.51);
      let footGoal=[
        baseX+footTravel*stepForward+stepIn,
        ankleY+liftTravel+(leading?.026*max(0,chamber)*Number(!kick):0),
        pz+side*style.width+footTravel*stepSide
      ];
      let footPitch=liftTravel*(footPath<0?-.95:.62);
      let footYaw=side*(leading?.045:.35);
      let kneeHint=[pelvis[0]+.37,pelvis[1]-.28,pz+side*.082];
      if(preview) {
        const spread=f.model.look==='band'?.130:f.model.look==='judo'?.109:.071;
        const stand=[leading?.057:-.047,ankleY,pz+side*spread];
        footGoal=footGoal.map((v,i)=>studioBlend(v,stand[i]));
        footYaw=studioBlend(footYaw,side*(leading?.12:.22));
      }
      if(strikingLeg) {
        const ankleTarget=sub(aim,toeOffset);
        footGoal=footGoal.map((v,i)=>blend(v,ankleTarget[i],extension));
        footGoal[0]+=chamber*.115*(1-extension);
        footGoal[1]+=chamber*(clip==='sweep'?.10:.32)*(1-extension);
        footGoal[2]+=side*arc*(clip==='round'?.32:.17)*(1-extension);
        const chamberHint=[pelvis[0]+.48,pelvis[1]+.22,pz+side*(.11+abs(arc)*.41)];
        kneeHint=kneeHint.map((v,i)=>blend(v,chamberHint[i],actionWeight));
        footPitch=blend(footPitch,kickPitch,extension);
        footYaw+=arc*side*.55*(1-extension);
      } else if(kick) {
        footYaw+=rotationSign*.97*actionWeight;
      }
      if(inAir) { footGoal[0]-=side*.095*airbornePose; footGoal[1]+=(.11+(leading?.09:0))*airbornePose; }
      if(fall>0) { footGoal[0]+=side*.08*fall; footGoal[2]+=side*.061*fall; }
      if(!preview&&!onFloor&&!inAir&&!strikingLeg&&liftTravel<.006) {
        // Heel rise keeps the toe planted when weight moves beyond a flat-footed reach.
        const excess=max(0,length(sub(footGoal,pelvis))-.825);
        footPitch=max(0,footPitch,clamp(excess*5.3,0,.94),kick?actionWeight*.14:0);
        const toeAdvance=.19*(1-cos(footPitch))+.080*sin(footPitch);
        footGoal[0]+=cos(footYaw)*toeAdvance;
        footGoal[2]+=sin(footYaw)*toeAdvance;
        footGoal[1]+=.19*sin(footPitch)-.080*(1-cos(footPitch));
      }
      const [knee,foot]=flex(pelvis,footGoal,kneeHint,.421,.412);
      legBones.push(
        boneBetween([0,hipY,pz],pelvis,knee,lateralAt(hipYaw*.46),hipY-kneeY),
        boneBetween([0,kneeY,pz],knee,foot,lateralAt(footYaw*.37),kneeY-ankleY),
        poseBone([0,ankleY,pz],foot,[sin(footPitch),cos(footPitch),0],lateralAt(footYaw))
      );
    }
    const tilt=1.43*max(fall,wakingTilt)+airbornePose*(.18+.58*clamp((3.9-(f.vertical||0))/6.5,0,1));
    const c=cos(tilt), s=sin(tilt);
    const pelvisTravel=.46*s;
    let bones=[hip,trunk,head,...armBones,...legBones];
    if(nativeRig) {
      let action=max(walkWeight,crouch,hit,parry,blockWeight,fall,getUp,airbornePose,grapple,wakingTilt);
      if(attack) {
        const recoveryStart=move.startup+move.active;
        const total=recoveryStart+move.recovery;
        const onset=ease(0,min(6,move.startup*.67),attack.age);
        const release=1-ease(max(recoveryStart,total-12),total,attack.age);
        action=max(action,onset*release);
      }
      const towardGuard=max(studioWeight,1-clamp(action,0,1));
      const idleBreath=sin(time*style.tempo)*.005*(1-studioWeight);
      const stepDistance=(min(attack?.startDistance??distance,move?.range??distance)-.12)/sXZ;
      const kickExtension=clip==='round'?ease(.30,.50,motionTime)*(1-ease(.58,.79,motionTime)):extension;
      const kickInfo=kick&&attack?{time:motionTime,clip,side:strikeSide,extension:kickExtension,chamber,aim,arc,stepDistance}:null;
      bones=retargetJiho(nativeRig,bones,1-towardGuard,idleBreath,kickInfo);
    }
    const jointData=new Float32Array(boneCount*16);
    bones.forEach((m,i)=>jointData.set(m,i*16));
    return {
      joints:jointData,
      world:matrix([fx*c*sXZ,s*sXZ,fz*c*sXZ],[-fx*s*sY,c*sY,-fz*s*sY],[-fz*sXZ,0,fx*sXZ],
        [origin.x+fx*pelvisTravel,origin.height+.34*s,origin.z+fz*pelvisTravel])
    };
  }

  const vertexSource = `
    attribute vec3 position, normal, tint;
    attribute vec2 uv, bones;
    attribute vec4 extraSkin;
    attribute float weight, kind;
    uniform mat4 joint[15], world;
    uniform vec3 eye, camRight, camUp, camForward;
    uniform vec2 field;
    uniform mediump float shadowPass;
    varying vec3 vNormal, vView, vTint;
    varying vec2 vUv;
    varying float vDepth, vKind;
    void main() {
      vec4 point=vec4(position,1.);
      mat4 a=joint[int(bones.x)], b=joint[int(bones.y)];
      float firstWeight=1.-weight-extraSkin.z-extraSkin.w;
      vec4 skinned=a*point*firstWeight+b*point*weight;
      vec3 skinnedNormal=mat3(a)*normal*firstWeight+mat3(b)*normal*weight;
      if(extraSkin.z>0.) {
        mat4 c=joint[int(extraSkin.x)];
        skinned+=c*point*extraSkin.z;
        skinnedNormal+=mat3(c)*normal*extraSkin.z;
      }
      if(extraSkin.w>0.) {
        mat4 d=joint[int(extraSkin.y)];
        skinned+=d*point*extraSkin.w;
        skinnedNormal+=mat3(d)*normal*extraSkin.w;
      }
      vec4 p=world*skinned;
      vNormal=mat3(world)*skinnedNormal;
      if(shadowPass>.5) {
        p.xz+=max(p.y,0.)*vec2(.42,-.27);
        p.y=.030;
      }
      vec3 d=p.xyz-eye;
      vDepth=dot(d,camForward);
      gl_Position=vec4(dot(d,camRight)*field.x,dot(d,camUp)*field.y,vDepth*1.005-.36,vDepth);
      vView=-d; vUv=uv; vTint=tint; vKind=kind;
    }`;
  const fragmentSource = `
    precision mediump float;
    uniform sampler2D atlas;
    uniform vec3 fog;
    uniform float sunset, shadowPass, studio;
    varying vec3 vNormal, vView, vTint;
    varying vec2 vUv;
    varying float vDepth, vKind;
    void main() {
      if(shadowPass>.5) {
        gl_FragColor=vec4(.053,.047,.067,mix(.23,.17,studio));
        return;
      }
      vec3 n=normalize(vNormal), v=normalize(vView);
      vec3 sampled=vUv.x<0.?vec3(1.):texture2D(atlas,vUv).rgb;
      vec3 base=pow(max(vec3(.005),sampled*vTint),vec3(2.2));
      vec3 key=normalize(vec3(-.46,.72,.45)), fill=normalize(vec3(.63,.30,-.72));
      float diffuse=max(0.,dot(n,key)), back=max(0.,dot(n,fill));
      float skin=1.-step(.45,abs(vKind-1.));
      float leather=1.-step(.45,abs(vKind-3.)), metal=step(3.5,vKind);
      float hair=1.-step(.45,abs(vKind-2.));
      float roughness=.81-.43*leather-.39*hair-.59*metal-.20*skin;
      float sheen=pow(max(0.,dot(n,normalize(key+v))),mix(70.,8.,roughness));
      float rim=pow(1.-max(0.,dot(n,v)),3.);
      vec3 warm=mix(vec3(1.,.96,.89),vec3(1.,.85,.74),sunset);
      vec3 cool=mix(vec3(.57,.69,.88),vec3(.63,.51,.75),sunset);
      vec3 light=mix(vec3(.39,.41,.45),vec3(.59,.58,.57),studio)
        +(.71*diffuse+.07*skin)*warm+.24*back*cool;
      vec3 spec=warm*sheen*(.012+.035*leather+.032*hair+.20*metal+.014*skin);
      vec3 rgb=pow(max(vec3(.0),base*light+spec+cool*rim*(.006+.018*back)),vec3(.455));
      gl_FragColor=vec4(mix(rgb,fog,clamp((vDepth-8.)*.018,0.,.26)),1.);
    }`;
  function compile(gl) {
    const program=gl.createProgram();
    for(const [kind,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]) {
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    return program;
  }
  const importedMeshes=new WeakMap();
  function importedSource(model) {
    if(model.id==='CH-01')return globalThis.SchoolJiho;
    if(model.id==='CH-02')return globalThis.SchoolDohyeon;
  }
  function binaryData(base64) {
    if(typeof Buffer==='function')return Uint8Array.from(Buffer.from(base64,'base64'));
    return Uint8Array.fromBase64?Uint8Array.fromBase64(base64):Uint8Array.from(atob(base64),ch=>ch.charCodeAt(0));
  }
  function importedGeometry(source) {
    if(importedMeshes.has(source))return importedMeshes.get(source);
    const packed=binaryData(source.vertices), view=new DataView(packed.buffer);
    const record=source.fourWeights?24:20;
    const count=packed.length/record, vertices=new Float32Array(count*stride);
    const extraSkin=source.fourWeights?new Float32Array(count*4):null;
    for(let i=0,j=0,v=0;i<packed.length;i+=record,j+=stride,v+=4) {
      for(let k=0;k<3;k++)vertices[j+k]=view.getInt16(i+2*k,true)/8192;
      const normal=unit([6,8,10].map(k=>view.getInt16(i+k,true)));
      vertices.set(normal,j+3);
      vertices[j+6]=view.getUint16(i+12,true)/65535;
      vertices[j+7]=view.getUint16(i+14,true)/65535;
      vertices[j+8]=packed[i+16];
      vertices[j+9]=packed[i+17];
      vertices[j+10]=packed[i+18]/255;
      vertices.set(white,j+12);
      if(extraSkin) {
        extraSkin[v]=packed[i+19];extraSkin[v+1]=packed[i+20];
        extraSkin[v+2]=packed[i+21]/255;extraSkin[v+3]=packed[i+22]/255;
      }
    }
    const indexBytes=binaryData(source.indices);
    const indices=source.wide?new Uint32Array(indexBytes.buffer):new Uint16Array(indexBytes.buffer);
    const geometry={vertices,indices,corrections:source.corrections,extraSkin,bind:source.rig?.bind};
    importedMeshes.set(source,geometry);
    return geometry;
  }
  function fighterTexture(model) {
    const source=importedSource(model);
    const texture=source?.textureFrom==='dohyeon'?globalThis.SchoolDohyeon?.texture:source?.texture;
    return texture||globalThis.SchoolFighterTextures?.[model.portrait];
  }
  function skinPose(joints,corrections) {
    if(!corrections)return joints;
    const corrected=new Float32Array(joints.length);
    for(let i=0;i<corrections.length;i++) {
      const a=i*16,b=corrections[i];
      for(let column=0;column<16;column+=4)for(let row=0;row<4;row++) {
        corrected[a+column+row]=joints[a+row]*b[column]+joints[a+4+row]*b[column+1]+
          joints[a+8+row]*b[column+2]+joints[a+12+row]*b[column+3];
      }
    }
    return corrected;
  }
  // UV seams and hard normals remain distinct; adjacent smooth triangles share GPU vertices.
  function indexedGeometry(model) {
    const imported=importedSource(model);
    if(imported)return importedGeometry(imported);
    const source=geometry(model), bits=new Uint32Array(source.buffer,source.byteOffset,source.length);
    const count=source.length/stride, indices=new Uint32Array(count);
    let capacity=1;
    while(capacity<count*2)capacity*=2;
    const table=new Uint32Array(capacity), unique=new Uint32Array(count);
    let vertexCount=0;
    for(let i=0;i<count;i++) {
      const at=i*stride;
      let h=2166136261;
      for(let k=0;k<stride;k++)h=Math.imul(h^bits[at+k],16777619);
      let slot=(h^(h>>>16))&(capacity-1);
      while(table[slot]) {
        const prior=unique[table[slot]-1]*stride;
        let k=0;
        while(k<stride && bits[at+k]===bits[prior+k])k++;
        if(k===stride)break;
        slot=(slot+1)&(capacity-1);
      }
      if(!table[slot]) {unique[vertexCount]=i;table[slot]=++vertexCount;}
      indices[i]=table[slot]-1;
    }
    const vertices=new Float32Array(vertexCount*stride);
    for(let i=0;i<vertexCount;i++)vertices.set(source.subarray(unique[i]*stride,(unique[i]+1)*stride),i*stride);
    return {vertices,indices:vertexCount<65536?new Uint16Array(indices):indices};
  }
  class FighterRenderer {
    constructor(gl,onReady) {
      this.gl=gl;
      this.onReady=onReady;
      this.entries=new Map();
      this.program=compile(gl);
      this.attrib=[['position',3,0],['normal',3,3],['uv',2,6],['bones',2,8],['weight',1,10],['kind',1,11],['tint',3,12]]
        .map(([key,count,index])=>[gl.getAttribLocation(this.program,key),count,index]);
      this.extraSkinLocation=gl.getAttribLocation(this.program,'extraSkin');
      this.uniform=Object.fromEntries(['joint[0]','world','eye','camRight','camUp','camForward','field','atlas','fog','sunset','shadowPass','studio']
        .map(name=>[name,gl.getUniformLocation(this.program,name)]));
      this.hasStencil=gl.getContextAttributes().stencil;
      this.anisotropy=gl.getExtension('EXT_texture_filter_anisotropic');
    }
    prepare(model) {
      if(this.entries.has(model.id))return this.entries.get(model.id);
      const src=fighterTexture(model);
      if(!src)return null;
      const gl=this.gl, {vertices,indices,corrections,extraSkin}=indexedGeometry(model);
      const wide=indices instanceof Uint32Array;
      if(wide && !gl.getExtension('OES_element_index_uint')) {
        this.entries.set(model.id,null);
        return null;
      }
      const entry={ mesh:gl.createBuffer(), indices:gl.createBuffer(), texture:gl.createTexture(),
        count:indices.length, indexType:wide?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,corrections,ready:false };
      this.entries.set(model.id,entry);
      gl.bindBuffer(gl.ARRAY_BUFFER,entry.mesh);
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,entry.indices);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      if(extraSkin) {
        entry.extraSkin=gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER,entry.extraSkin);
        gl.bufferData(gl.ARRAY_BUFFER,extraSkin,gl.STATIC_DRAW);
      }
      const image=new Image();
      image.onload=()=>{
        gl.bindTexture(gl.TEXTURE_2D,entry.texture);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        if(this.anisotropy) {
          const ext=this.anisotropy;
          gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        }
        gl.generateMipmap(gl.TEXTURE_2D);
        entry.ready=true;
        this.onReady?.();
      };
      image.src=src;
      return entry;
    }
    draw(actors,match,view,fog,inspection,performing) {
      const gl=this.gl, u=this.uniform;
      gl.useProgram(this.program);
      for(const key of ['eye','camRight','camUp','camForward'])gl.uniform3fv(u[key],view[key]);
      gl.uniform2fv(u.field,view.field);
      gl.uniform3fv(u.fog,fog);
      gl.uniform1f(u.sunset,!inspection && match.config.stage==='ST-02'?1:0);
      gl.uniform1f(u.studio,inspection?1:0);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u.atlas,0);
      const posed=actors.map(([fighter,entry])=>({entry,pose:joints(fighter,match,inspection?1-Number(performing):0)}));
      const renderPoses=()=>this.drawPoses(posed,u);
      if(this.hasStencil) {
        gl.enable(gl.STENCIL_TEST);
        gl.stencilFunc(gl.EQUAL,0,0xff);
        gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR);
        gl.depthMask(false);
        gl.uniform1f(u.shadowPass,1);
        renderPoses();
        gl.depthMask(true);
        gl.disable(gl.STENCIL_TEST);
      }
      gl.uniform1f(u.shadowPass,0);
      renderPoses();
      for(const [loc] of this.attrib) gl.disableVertexAttribArray(loc);
      gl.disableVertexAttribArray(this.extraSkinLocation);
    }
    drawPoses(posed,u) {
      const gl=this.gl;
      for(const {entry,pose} of posed) {
        gl.uniformMatrix4fv(u['joint[0]'],false,skinPose(pose.joints,entry.corrections));
        gl.uniformMatrix4fv(u.world,false,pose.world);
        gl.bindTexture(gl.TEXTURE_2D,entry.texture);
        gl.bindBuffer(gl.ARRAY_BUFFER,entry.mesh);
        for(const [loc,count,index] of this.attrib) {
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc,count,gl.FLOAT,false,stride*4,index*4);
        }
        const extra=this.extraSkinLocation;
        if(entry.extraSkin) {
          gl.bindBuffer(gl.ARRAY_BUFFER,entry.extraSkin);
          gl.enableVertexAttribArray(extra);
          gl.vertexAttribPointer(extra,4,gl.FLOAT,false,0,0);
        } else {
          gl.disableVertexAttribArray(extra);
          gl.vertexAttrib4f(extra,0,0,0,0);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,entry.indices);
        gl.drawElements(gl.TRIANGLES,entry.count,entry.indexType,0);
      }
    }
  }
  if(typeof module==='object' && module.exports) module.exports={geometry,indexedGeometry,fighterTexture,joints,stride,boneCount};
  else globalThis.SchoolFighterRenderer=FighterRenderer;
})();
