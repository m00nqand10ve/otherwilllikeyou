// Residential plots behind the market street. Coordinates are in world metres.
window.buildMarketGardens=function({scene,ground,part,solid,wall,plot,lane,pad,treeSlot}){
  const brick=0x995d43,wood=0x815d40,iron=0x476469;
  const earth=[0x998263,0x998462,0x988060],stone=[0xada590,0xafa593,0xaba18e];
  const turf=[0x888e57,0x8d915c,0x92955d];
  lane([[-454.5,-73.66],[-444,-58],[-443.4,-45],[-450,-33]],1.08,[2.35,1.5,1.5,1.65]);
  // A shared court and a bicycle shelter open directly off opposite sides of the lane.
  pad(-442.5,-433,-60,-54,turf);
  pad(-442.5,-429,-54,-46,stone);
  pad(-443,-429,-46,-41,stone);
  pad(-429,-424,-50,-41,earth);
  pad(-424,-421,-46,-41,turf);
  pad(-443,-435,-41,-36,turf);
  pad(-455,-445,-54,-49,stone);
  pad(-450,-444.9,-49,-41,stone);
  pad(-449,-445.5,-41,-36,earth);
  pad(-449,-445,-57,-54,turf);
  wall(-441.9,-59.6,-433.5,-59.6,.63);
  wall(-428.8,-41.4,-421.4,-41.4,.62);
  wall(-454.8,-53.8,-454.8,-49.3,.7);
  const ivory=0xe8dfc5, blue=0x356478;
  function post(x,z,top,w,tint){
    const base=ground(x,z);
    part(x,(base+top)/2,z,w,top-base,w,tint);
    solid(x,z,w,w);
  }
  function shelter(x,z,w,d,tint){
    const top=ground(x,z)+2.92;
    for(const side of [-1,1]){
      for(const end of [-1,1])post(x+side*(w/2-.32),z+end*(d/2-.3),top,.14,iron);
      part(x,top-.13,z+side*(d/2-.3),w-.2,.18,.12,iron);
      part(x+side*(w/2-.32),top-.13,z,.12,.16,d,iron);
    }
    part(x,top,z,w,.12,d,tint);
    for(let j=0;j<=16;j++)part(x+w*(j/16-.5),top+.072,z,.045,.047,d,tint);
  }
  shelter(-451.5,-52.1,6,3.1,0x597884);
  // Rounded steel hoops and wheel channels for eight bikes.
  for(let j=0;j<8;j++){
    const x=-453.8+j*.66,z=-52.85,y=ground(x,z);
    for(const s of [-1,1]){
      part(x+s*.105,y+.41,z,.043,.76,.052,iron);
      part(x+s*.105,y+.13,z+.8,.04,.09,1.65,iron);
    }
    part(x,y+.78,z,.25,.055,.055,iron);
  }
  solid(-451.5,-52.05,5.1,1.8);
  // Level table top, with each support cut to the sloping ground.
  const tx=-436,tz=-45.9,top=ground(tx,tz)+.86;
  for(const s of [-1,1]){
    const x=tx+s*.94,y=ground(x,tz);
    part(x,(top+y)/2,tz,.22,top-y,1.12,0x948e7f);
    part(tx,top+.064,tz+s*.74,2.75,.012,.032,ivory);
    part(tx+s*1.36,top+.064,tz,.03,.012,1.48,ivory);
  }
  part(tx,top,tz,2.76,.115,1.52,blue);
  part(tx,top+.064,tz,2.73,.012,.02,ivory);
  part(tx,top+.149,tz,.038,.18,1.7,iron);
  part(tx,top+.245,tz,.045,.018,1.7,ivory);
  solid(tx,tz,2.76,1.52);
  shelter(-437.5,-55.95,6.6,4.15,0x9e5945);
  for(const x of [-439,-436]){
    const z=-56,y=ground(x,z)+.83;
    part(x,y-.4,z,.38,.86,.38,0x857d70);
    part(x,y,z,1.14,.12,1.14,0xc6ac7f);
    solid(x,z,1.14,1.14);
    for(let i=0;i<10;i++){
      part(x,y+.065,z+(i-4.5)*.096,.79,.008,.009,wood);
      if(i<9)part(x+(i-4)*.096,y+.065,z,.009,.008,.87,wood);
    }
    for(const s of [-1,1]){
      const v=z+s*1.05,h=ground(x,v)+.32;
      part(x,h,v,.34,.55,.34,0x888275);
      part(x,h+.23,v,.51,.11,.48,0xb5ab91);
      solid(x,v,.51,.48);
      for(const [i,j] of [[-4,4.5],[-1,3.5],[2,2.5],[0,.5],[3,1.5]])
        part(x+i*s*.096,y+.085,z+s*j*.096,.089,.047,.089,s>0?0x983d2b:0x393830,true);
    }
  }
  for(const [x,z] of [[-439,-42],[-433,-42],[-426,-42.4],[-435,-52.5]]){
    const y=ground(x,z);
    for(const s of [-1,1]){
      const u=x+s*.97,b=ground(u,z);
      part(u,(b+y+.53)/2,z,.16,y+.53-b,.46,iron);
    }
    for(let j=-1;j<=1;j++)part(x,y+.55,z+j*.17,2.42,.083,.15,wood);
    solid(x,z,2.42,.5);
  }
  for(const [x,z] of [[-440,-38.4],[-436.5,-38.4],[-422.4,-44.6],[-447,-55.5]]){
    treeSlot(x,z);
    for(let i=-2;i<=2;i++)for(const s of [-1,1]){
      const u=x+.39*i,v=z+.95*s;
      part(u,ground(u,v)+.18,v,.39,.23,.15,brick);
      part(v-z+x,ground(v-z+x,u-x+z)+.18,u-x+z,.15,.23,.39,brick);
    }
  }
  pad(-462,-454,-34,-16,turf);
  pad(-466,-462,-22,-16,earth);
  pad(-492,-482,-27,-21,turf);
  pad(-503,-496,-16,-12,earth);
  pad(-514,-504,-8,-3,earth);
  pad(-478,-473,-18,-16,turf);
  pad(-454,-441,-33,-16,earth);
  pad(-478,-441,-16,-3,stone);
  pad(-496,-478,-21,-3,earth);
  pad(-504,-496,-12,-3,turf);
  pad(-506,-498,-3,15,earth);
  pad(-525,-506,-3,15,turf);
  pad(-478,-441,-3,15,earth);
  pad(-506,-441,15,18,stone);
  pad(-498,-478,13,15,turf);
  // Narrow raised ridges rather than a single flat green rectangle.
  function field(x,z,w,d,rows,tint){
    solid(x,z,w,d);
    const pitch=w/rows;
    const seeds=[],workRows=[];
    for(let i=0;i<rows;i++){
      const u=x-w/2+pitch*(i+.5);
      const row=[];workRows.push(row);
      for(let j=0;j<d;j++){
        const v=z-d/2+j+.5,y=ground(u,v);
        row.push({x:u+pitch*.39,y:y+.217,z:v});


        seeds.push([u,y+.30,v]);
      }
    }
    townCrops.plant(scene,seeds,["向日葵","玉米","高粱","油菜","小麦","向日葵","油菜"][marketPlot++],tint,workRows,w*d);
  }
  let marketPlot=0;
  for(let i=0;i<2;i++){
    field(-519.7+i*8.9,5.5,7.6,14,6,[0x727e46,0xa29a50][i]);
    field(-471.6+i*10,6.4,8.6,13,7,[0x627945,0x8c984e][i]);
    plot(-491.8+i*6.8,-15.6,5.5,8);
    plot(-444,-28+i*6.5,3.8,5);
  }
  wall(-524.8,14.6,-506.3,14.6,.59);
  wall(-477.7,14.5,-458,14.5,.66);
  wall(-495.6,-20.7,-481.5,-20.7,.77);
  wall(-441.35,-32.6,-441.35,-18,.65);
  function shed(x,z,roof){
    const top=ground(x,z)+3.05;
    for(const u of [x-2.8,x,x+2.8])for(const v of [z-1.75,z+1.75]){
      const base=ground(u,v);
      part(u,(base+top)*.5,v,.16,top-base,.16,wood);
      solid(u,v,.16,.16);
    }
    for(const side of [-1,1]){
      part(x,top-.12,z+side*1.75,6,.18,.2,wood);
      part(x+side*2.8,top-.12,z,.14,.18,3.5,wood);
    }
    part(x,top,z,6.54,.14,4.5,roof);
    for(let i=-10;i<=10;i++)part(x+i*.31,top+.083,z,.047,.047,4.46,roof);
    part(x,top-.54,z-1.75,5.62,.66,.09,brick);
    for(let i=0;i<5;i++){
      const u=x-2+i,v=z-1.1,y=ground(u,v)+.09;
      for(let j=0;j<1+(i%3);j++){
        part(u,y+.18+j*.38,v,.86,.35,.74,0xb48958);
        part(u,y+.31+j*.38,v,.9,.066,.78,wood);
      }
    }
    solid(x,z-1.22,5.62,1.1);
  }
  shed(-473,-13,0x587c81);shed(-446,1,0x975b46);
  // Maize and beans drying on woven mats; each tile follows the slope.
  for(let i=0;i<3;i++)for(let j=0;j<2;j++){
    const x=-466+i*3.38,z=-13.72+j*3.07;
    solid(x,z,2.86,2.28);
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
      const u=x+a*.57,v=z+b*.45,y=ground(u,v);
      part(u,y+.12,v,.572,.073,.452,0xb28b5c);
      part(u,y+.17,v,Math.abs(a)===2?.43:.57,.06,.42,[0xd9a13d,0xc67b3e,0xd1b25b][(i+j)%3]);
    }
  }
  // A shared wash trough and drying poles along the east wall.
  for(let j=0;j<2;j++){
    const x=-444,z=-13+j*5;
    for(const s of [-1,1]){
      const u=x+s*1.95,y=ground(u,z);
      part(u,y+1.18,z,.084,2.36,.084,iron);solid(u,z,.1,.1);
    }
    const y=ground(x,z)+2.15;
    part(x,y,z,4.1,.052,.052,iron);
    for(let i=0;i<4;i++){
      const h=.76+(i+j)%3*.19;
      part(x-1.35+i*.91,y-h/2,z,.75,h,.045,[0x698798,0xe2d6b7,0x9b6660,0x768168][(i+j)%4]);
    }
    solid(x,z,3.52,.06);
  }
  const y=ground(-444,-4.4);
  solid(-444,-4.4,2.8,1);
  part(-444,y+.46,-4.4,2.8,.86,1,0x88877a);
  part(-444,y+.9,-4.4,2.56,.046,.78,0x627e82);
  for(const s of [-1,1]){
    part(-444+s*.7,y+1.13,-4.8,.06,.57,.06,iron);
    part(-444+s*.7,y+1.39,-4.65,.06,.06,.36,iron);
  }
  field(-449,10,12,7,10,0x818f4b);
  field(-459,-27,4.6,11,4,0x8b914c);
  field(-487,-24,8,4,7,0xa2924b);
  wall(-461.8,-33.7,-461.8,-23.5,.72);
  wall(-514,-7.6,-505,-7.6,.56);
  // Raised bamboo frames for the climbing vegetables alongside the footpath.
  for(const x of [-455.9,-453.6]){
    for(let j=0;j<6;j++){
      const z=-28+j*1.6,y=ground(x,z);
      for(const s of [-1,1]){
        part(x+s*.24,y+1,z,.061,2.04,.061,0xb49b64,false,s*.26);
      }
      part(x,y+1.96,z,.08,.08,1.65,0xb49b64);
      part(x,y+.33,z,.75,.44,1.5,0x6e884c);
      part(x,y+.79,z,.5,.56,1.19,0x829653);
    }
    solid(x,-24,1.03,9.6);
  }
  for(const [x,z] of [[-452,-30],[-452,-25],[-495,-5],[-501,-9],[-503,12],[-455,2],[-443,5]])treeSlot(x,z);
};
