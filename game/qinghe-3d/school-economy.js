// Prices, journals and account snapshots use fen. Player-facing methods use yuan.
// Catalog IDs match qinghe-outlets/catalog.json. Its current entries have no prices,
// so the optional bridge can supply prices in fen and receive posted transactions.
window.createQingheSchoolEconomy=function(saved,bridge) {
  'use strict';
  bridge??={};
  const products={
    grain:[28,'青禾粮油','大米',500], greens:[21,'北街生鲜小超市','时蔬',400],
    meat:[63,'河西鲜肉铺','猪肉',2400], books:[2,'启明打印复印社','教材讲义',600],
    repair:[25,'兴旺五金水暖','水管维修工单',24000], stationery:[1,'校门口文具店','自动铅笔',300],
    snack:[9,'老街小卖部','辣条',200], breakfast:[3,'豆香早点铺','豆浆包子',400],
    drink:[5,'甜水铺','奶茶',500], lunch:[4,'路口手抓饼','加蛋手抓饼',700],
    kit:[1,'校门口文具店','绘图套装',2200]
  };
  const clone=x=>JSON.parse(JSON.stringify(x));
  const valid=n=>Number.isSafeInteger(n)&&n>=0;
  const yuan=n=>typeof n==='number'?Math.round(n*100):0;
  const wallet=id=>id==='cash'||id==='card';
  const old=clone(saved??{});
  const accounts={school:300000,cash:1500,card:3500,family:50000,government:0,households:0,utilities:0};
  for(const [id,n] of Object.entries(old.accounts??{})) if(Number.isSafeInteger(n)&&(n>=0||id==='government'||id==='households')&&
    (Object.hasOwn(accounts,id)||/^(outlet:\d+|teacher:[\w-]+)$/.test(id))) accounts[id]=n;
  const state={version:1,accounts,lastDay:Number.isInteger(old.lastDay)?old.lastDay:-1,
    opening:valid(old.opening)?old.opening:accounts.school,income:valid(old.income)?old.income:0,
    expense:valid(old.expense)?old.expense:0,satisfaction:valid(old.satisfaction)?Math.min(100,old.satisfaction):75,
    journal:Array.isArray(old.journal)?old.journal.filter(r=>valid(r?.amount)).slice(-120):[],
    orders:Array.isArray(old.orders)?old.orders.filter(r=>valid(r?.amount)).slice(-30):[],
    today:old.today??{},visits:old.visits??{},snacks:valid(old.snacks)?old.snacks:0};
  // Government and aggregate households are external clearing accounts, recorded net.
  function post(from,to,amount,label,ctx,detail={}) {
    if(ctx.story||ctx.dayId||!valid(amount)||!amount||from===to) return false;
    const debit=(accounts[from]??0)-amount, credit=(accounts[to]??0)+amount;
    if(!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||
      (debit<0&&from!=='government'&&from!=='households')) return false;
    accounts[from]=debit; accounts[to]=credit;
    if(from==='school') state.expense+=amount;
    if(to==='school') state.income+=amount;
    const record={day:ctx.day??0,minutes:Math.floor(ctx.minutes??0),from,to,amount,label,...detail};
    state.journal.push(record);
    if(state.journal.length>120) state.journal.shift();
    if(detail.order) {
      state.orders.push(record);
      if(state.orders.length>30) state.orders.shift();
    }
    if(detail.visits) {
      state.visits[detail.outlet]=(state.visits[detail.outlet]??0)+detail.visits;
      state.today.visits=(state.today.visits??0)+detail.visits;
    }
    bridge.post?.({...record});
    if(wallet(from)&&!wallet(to)) ctx.signal?.('spend',amount/100);
    return true;
  }
  function quote(key) {
    if(!Object.hasOwn(products,key)) return null;
    const [outlet,name,item,fallback]=products[key];
    const shop=window.qingheOutlets?.loaded?.find(s=>s.id===outlet);
    const price=bridge.price?.(outlet,key)??shop?.prices?.[key];
    return {outlet,name:shop?.name??name,item,unit:valid(price)&&price>0?price:fallback};
  }
  function order(key,qty,from,ctx) {
    const p=quote(key);
    if(!p||!valid(qty)||!qty) return false;
    const order=from==='school';
    // One teacher can buy two bunches on the same trip. Group sales represent
    // one serving per visitor and procurement is not a retail visit.
    const visits=order?0:from==='households'?qty:1;
    return post(from,'outlet:'+p.outlet,p.unit*qty,p.name+' · '+p.item,ctx,
      {...p,qty,order,visits});
  }
  function rateMeal(delta) {
    if(Number.isFinite(delta)) state.satisfaction=Math.min(100,Math.max(0,state.satisfaction+Math.round(delta)));
    return state.satisfaction;
  }
  function update(ctx) {
    if(ctx.story||ctx.dayId||!Number.isInteger(ctx.day)||ctx.day<=state.lastDay) return;
    const {day,calendar={}}=ctx;
    state.lastDay=day;
    const events=calendar.events??[], off=calendar.holiday||calendar.weekday>5;
    const opening=events.includes('开学典礼'), fair=events.some(e=>['运动会','家长会','校庆'].includes(e));
    const cycle=off?'假期':opening?'开学':fair?'活动日':calendar.exam?'考试周':'平日';
    const scale=off ? .12 : fair ? 1.8 : calendar.exam ? .8 : 1;
    const daily=state.today={day,cycle,visits:0,outside:0,inside:0,allowance:0};
    const policy=ctx.events?.policy?.()??{};
    const rate=Number.isFinite(policy.allowanceRate)?Math.max(0,policy.allowanceRate):1;
    const allowance=Math.round((off?500:1200)*rate);
    if(day%7===0) post('households','family',12000,'家庭生活费',ctx);
    if(post('family','cash',allowance,'今日零花钱',ctx)) daily.allowance=allowance;
    if(!off) {
      // The player pays independently at the cafeteria, never charge them in the group order.
      const students=ctx.schoolClass?.students?.filter(s=>s.id!=='hechen').length??14;
      const outside=Math.round(students*(.05+(100-state.satisfaction)*.005));
      daily.outside=outside; daily.inside=students-outside;
      const teachers=ctx.timetable?.teachers??bridge.teachers??['teacher_head','teacher_duty'];
      post('government','school',teachers.length*8500+11000,'财政 · 日常办学拨款',ctx);
      if(opening) {
        post('households','school',students*3000,'开学学杂费',ctx);
        order('books',students,'school',ctx);
      }
      post('households','school',daily.inside*600,'食堂 · 团餐',ctx);
      for(const [key,weight] of [['grain',.15],['greens',.2],['meat',.08]]) {
        if(!order(key,Math.ceil(weight*daily.inside),'school',ctx)) rateMeal(-5);
      }
      post('school','utilities',4500,'水电费',ctx);
      if(calendar.weekday===1||opening) order('repair',1,'school',ctx);
      for(const teacher of teachers) {
        const id=teacher.id??teacher;
        if(typeof id!=='string'||!/^teacher_[\w-]+$/.test(id)) continue;
        const family='teacher:'+id;
        if(post('school',family,8500,'教师日薪 · '+(teacher.name??id),ctx)) order('greens',2,family,ctx);
      }
      order('lunch',outside,'households',ctx);
    }
    for(const [key,count] of [['stationery',opening?28:calendar.exam?11:4],['breakfast',10],['snack',7],['drink',5]])
      order(key,Math.round(count*scale),'households',ctx);
  }
  function spend(id,amount,label,ctx={}) {
    if(!wallet(id)) return false;
    if(id==='card') return !ctx.events?.policy?.()?.cardLost&&post(id,'school',yuan(amount),label,ctx);
    const p=quote('snack');
    return post(id,'outlet:'+p.outlet,yuan(amount),label,ctx,{outlet:p.outlet,visits:1});
  }
  function shopOpen(ctx) {
    const policy=ctx.events?.policy?.()??{};
    return policy.outingsAllowed!==false&&!ctx.lesson&&!ctx.block?.study&&!ctx.story&&!ctx.dayId&&
      ctx.minutes>=380&&ctx.minutes<(policy.curfew??1260);
  }
  function buy(key,ctx) {
    if(!['stationery','snack','breakfast','drink','lunch','kit'].includes(key)||!shopOpen(ctx)) return false;
    if(!order(key,1,'cash',ctx)) return false;
    if(key==='snack') state.snacks++;
    return true;
  }
  function shareSnack(ctx) {
    if(ctx.story||ctx.dayId||(!state.snacks&&!buy('snack',ctx))) return false;
    state.snacks--;
    return true;
  }
  return {snapshot:()=>clone(state),onBell:(_,ctx)=>update(ctx),update,quote,spend,buy,rateMeal,shopOpen,shareSnack,
    satisfaction:()=>state.satisfaction,balance:id=>(accounts[id]??0)/100,
    topUp:(amount,ctx={})=>!ctx.events?.policy?.()?.cardLost&&post('cash','card',yuan(amount),'饭卡充值',ctx),
    earn:(id,amount,label,ctx={})=>wallet(id)&&post('family',id,yuan(amount),label,ctx)};
};
