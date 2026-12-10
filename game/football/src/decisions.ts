/** Translate upstream decisions without reimplementing the rules or rendering unescaped HTML. */
export const RESTART_LABELS:Readonly<Record<string,string>>={kickoff:'中圈开球',throwIn:'边线球',corner:'角球',goalKick:'门球',freeKick:'任意球',penalty:'点球'};
export function decisionText(raw:string,players:readonly {name:string;label:string}[],teams:readonly string[]){
  let text=raw;
  for(const p of players)text=text.replaceAll(p.name,p.label);
  text=text.replaceAll(teams[0],'白队').replaceAll(teams[1],'红队');
  let m=text.match(/^(?:Free kick|Penalty) to (.+) — foul by (.+)$/);
  if(m)return `${m[2]}犯规，${m[1]}${text.startsWith('Penalty')?'点球':'任意球'}`;
  m=text.match(/^Yellow card for (.+), (.+)$/);if(m)return `${m[2]}${m[1]}：黄牌警告`;
  m=text.match(/^Red card: (.+), (.+), is sent off$/);if(m)return `${m[2]}${m[1]}：红牌罚下`;
  for(const [english,chinese] of [['Corner kick to ','角球：'],['Goal kick to ','门球：'],['Throw-in to ','边线球：'],['Penalty kick to ','点球：'],['Kick-off: ','中圈开球：'],['Direct free kick to ','直接任意球：'],['Indirect free kick to ','间接任意球：']] as const){
    if(text.startsWith(english))return chinese+text.slice(english.length);
  }
  if(/second touch/i.test(text))return '二次触球违规，对方任意球';
  if(/No goal/i.test(text))return '本次触球不能直接得分，按裁判判罚重开';
  if(/Offside/i.test(text))return '越位，对方间接任意球';
  if(/^Advantage to /i.test(text))return '进攻有利，继续比赛';
  return '裁判判罚，按提示重开球';
}
/** Lower and lean the existing skeleton during a slide, then settle back without cumulative rotation. */
export function slidePresentation(time:number,lock:number,foot:number,fallen=false){
  const enter=Math.min(1,Math.max(0,time)/.12);
  const exit=Math.min(1,Math.max(0,lock-time)/.25);
  const weight=Math.min(enter,exit);
  return {weight,lower:(fallen?.55:.38)*weight,roll:fallen?(foot>0?1:-1)*1.25*weight:0,pitch:fallen?0:-.55*weight};
}
