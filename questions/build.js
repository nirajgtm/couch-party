// Puts the question files together into app/src/main/assets/content.js:  node questions/build.js
// quiz-hand: question|right|wrong|wrong|wrong.   bluff-hand: sentence with ___|right,other wordings|made up|made up.
// *-tables: "#kind|sentence with %" and under it "thing=answer,other wordings"; wrong answers come from the same table.
const fs=require('fs'),path=require('path'),D=__dirname,OUT=path.join(D,'../app/src/main/assets/content.js');
const read=f=>fs.readFileSync(path.join(D,f),'utf8').split('\n').map(x=>x.trim()).filter(Boolean);
let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648},mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const plain=s=>s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu,'');
// Nobody here follows sports.
const SPORT=/cricket|wicket|\bODIs?\b|\bIPL\b|T20|World Cup|Test (match|wicket|innings|stand|triple|batting|against)|batsman|bowl(ed|er|ing)|footbal|hockey|kabaddi|wrestl|WWE|WWF|Olympic|javelin|tennis|badminton|squash|boxing|boxer|chess|Ballon|Messi|Zidane|Maradona|Hand of God|French Open|Sikh\?|Fauja|marathon|Tendulkar|Sachin T|Kohli|Dhoni|Afridi|Miandad|Muralitharan|\bMalinga\b|Yuvraj|Khali|Undertaker|The Rock|doosra|umpire|spin deliver|centur(y|ies) (for|as)|Super Kings|Knight Riders|Punjab Kings|Boom Boom|Two Ws|Sultan of Swing|The Wall\?|Nelson in|Bradman|LBW|Eden Gardens|Gaddafi|Lord's balcony|Grand Slam|Bolt|Phelps|medal (in|at)|Abhinav|Mary Kom|Kabir Khan in|Phogat|Maxwell|unbeaten|Captain Russell|Milkha|\bgoal\b|stadium|volleyball|badminton|400 not|not out|leg-spinner|161 km|red card|referee|goalkeeper|Chandramukhi cup|snooker|bat that belonged|ten wickets|Usain/i;
const SPORTWORD=/cricket|batting|stumps|umpire|six$|kabaddi|wrestler|^box(er|ing)|football|penalty|red card|rugby|basketball|volleyball|tennis|badminton|shuttlecock|hockey|golf|baseball|karate|sumo|fencing|archery|javelin|hurdles|(high|long|triple) jump$|weightlift|gymnast|^surf|snowboard|skiing|ice skates|rowing|referee|finish line|podium|stadium|trophy|medal|snooker|bowling|stopwatch|cricket|racing|skateboard/i;
const WOMEN=new Set('Priyanka Chopra,Madhubala,Mahira Khan,Sanam Saeed,Sunidhi Chauhan,Mamta Sharma,Hema Malini,Madhuri Dixit,Aishwarya Rai,Kareena Kapoor,Kajol,Rani Mukerji,Ramya Krishnan,Deepika Padukone,Alia Bhatt,Vidya Balan,Sridevi,Kangana Ranaut,Disha Vakani,Smriti Irani,Ratna Pathak Shah,Mindy Kaling,Emma Watson,Alisha Chinai,Nazia Hassan,Alka Yagnik,Asha Bhosle,Lata Mangeshkar,Shreya Ghoshal,Abida Parveen,Celine Dion,Britney Spears,Shakira,Beyoncé,Rihanna,Adele,Taylor Swift,Whitney Houston,Billie Eilish,Marie Curie'.split(','));
const tables=(f,hole)=>{const out=[];let kind,say;for(const whole of read(f)){const [l,fakes]=whole.split('~');if(l[0]==='#'){[kind,say]=l.slice(1).split(/\|(.*)/s);continue}const cut=l.lastIndexOf('=');if(cut<1)throw Error(l);const q=say.replace('%',()=>l.slice(0,cut)),[a,...also]=hole?l.slice(cut+1).split(',').map(x=>x.trim()):[l.slice(cut+1)];out.push({kind,q,a,also,fakes:fakes&&fakes.split(',')})}return out};
let sport=0;const keep=(text)=>{if(SPORT.test(text)){sport++;return false}return true};
const report=[],seen=new Set(),once=q=>{const k=plain(q);if(seen.has(k))return false;seen.add(k);return true};

// Quiz
const rows=tables('quiz-tables.txt').filter(r=>keep(r.q+' '+r.a)),quiz=[];
for(const l of read('quiz-hand.txt')){const x=l.split('|');if(x.length!==5||new Set(x.map(plain)).size!==5)throw Error('quiz: '+l);if(keep(l)&&once(x[0]))quiz.push({kind:'hand',row:x})}
for(const r of rows){const set=rows.filter(x=>x.kind===r.kind),at=set.indexOf(r);
 if(plain(r.q.split('"')[1]||r.q).includes(plain(r.a))&&r.kind!=='capital'){report.push('gives itself away: '+r.q+' = '+r.a);continue}
 // Close neighbours are of the same time or place, so they make better wrong answers. Other right answers never count as wrong.
 const same=new Set(set.filter(x=>x.q===r.q).map(x=>x.a));const sex=['role','singer','science'].includes(r.kind)?x=>WOMEN.has(x.a)===WOMEN.has(r.a):()=>true;
 const near=mix(set.filter((x,i)=>Math.abs(i-at)<=14&&sex(x))).concat(mix(set.filter(sex)),mix(set)),wrong=[];for(const x of near)if(x.a!==r.a&&!same.has(x.a)&&!wrong.includes(x.a)&&!r.q.includes(x.a)&&wrong.length<3)wrong.push(x.a);
 if(wrong.length!==3)throw Error('few: '+r.q);if(once(r.q))quiz.push({kind:r.kind,row:[r.q,r.a,...wrong]})}
// Bluff
const facts=[];seen.clear();
for(const l of read('bluff-hand.txt')){const [q,a,...d]=l.split('|'),[x,...also]=a.split(',');if(!q.includes('___')||d.length!==2)throw Error('bluff: '+l);if(keep(l)&&once(q))facts.push({kind:'hand',q,a:x,also,d})}
// A made-up answer must fit its sentence: same form, same little word before the gap, same subject where possible.
const lead=q=>{const w=q.split('___')[0].trim().toLowerCase().split(/\s+/);return w[w.length-1]},many=s=>/[^s]s$/.test(s),big=s=>/^[A-Z]/.test(s);
const alike=(r,set)=>mix(set).map(x=>({x,s:(lead(x.q)===lead(r.q)?5:0)+(many(x.a)===many(r.a)?4:0)+(big(x.a)===big(r.a)?4:0)+(/ing$/.test(x.a)===/ing$/.test(r.a)?2:-2)-Math.abs(x.a.split(' ').length-r.a.split(' ').length)+(x.q.split('___')[1].length<4===r.q.split('___')[1].length<4?1:0)})).sort((a,b)=>b.s-a.s).slice(0,8).sort((a,b)=>b.s-a.s||0).map(o=>o.x);
const lies=tables('bluff-tables.txt',true).filter(r=>keep(r.q+' '+r.a));
for(const r of lies){if(r.q.split('___').length!==2)throw Error('bluff: '+r.q);if(!once(r.q))continue;const ok=new Set([r.a,...r.also].map(plain)),set=lies.filter(x=>x.kind===r.kind),d=[];
 if(r.kind==='phobia'||r.kind==='realname'||r.kind==='collective'||r.kind==='word'){}else if(new RegExp('\\b'+r.a.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','i').test(r.q))report.push('answer in the sentence: '+r.q+' = '+r.a);
 if(r.fakes){if(r.fakes.length!==2||r.fakes.some(x=>ok.has(plain(x))))throw Error('fakes: '+r.q);d.push(...r.fakes)}for(const x of alike(r,set))if(d.length<2&&!ok.has(plain(x.a))&&!d.includes(x.a)&&!/^\d+$/.test(x.a)===!/^\d+$/.test(r.a))d.push(x.a);for(const x of ['seven','forty'])if(d.length<2)d.push(x);
 if(r.a.length>40)throw Error('long '+r.q);facts.push({kind:r.kind,q:r.q,a:r.a,also:r.also,d})}
// Drawing
const had=new Set(),words={};for(const level of ['medium','hard','expert'])words[level]=read('words-'+level+'.txt').join(',').split(',').map(x=>x.trim()).filter(x=>{const k=plain(x);if(!k||SPORTWORD.test(x)||had.has(k))return false;if(x.length>34)throw Error('long '+x);had.add(k);return true});

// The party cards: party.txt has a part for each, one a line.
const PARTY={};let part;for(const l of read('party.txt')){if(l[0]==='#'){part=PARTY[l.slice(1)]=[];continue}const n=part===PARTY.same?l.split('|'):part===PARTY.odd?l.split('|'):part===PARTY.emoji?[l.slice(0,l.lastIndexOf('=')),...l.slice(l.lastIndexOf('=')+1).split(',')]:l;if((part===PARTY.same&&n.length!==5)||(part===PARTY.odd&&n.length!==2)||(part===PARTY.blanks&&l.split('___').length!==2)||(part===PARTY.emoji&&(n.length<2||!n[0])))throw Error('party: '+l);part.push(n)}
const order=l=>{const k=[...new Set(l.map(x=>x.kind))];return [k.flatMap(n=>l.filter(x=>x.kind===n)),k.map(n=>[n,l.filter(x=>x.kind===n).length])]};
const [Q,QK]=order(quiz),[F,FK]=order(facts);
fs.writeFileSync(OUT,'// Made by questions/build.js: change the files there, not this one.\n// Quiz: the question, the right answer, three wrong ones. The kinds say how many of each there are, in order.\nconst QUIZ = [\n'+Q.map(x=>'  '+JSON.stringify(x.row)+',\n').join('')+'];\nconst QUIZ_KINDS = '+JSON.stringify(QK)+';\n// Bluff: a true fact with a gap; also are other ways to say the right answer; d are made-up ones, used when there are too few.\nconst FACTS = [\n'+F.map(({q,a,also,d})=>'  '+JSON.stringify(Object.assign({q,a},also.length?{also}:{},{d}))+',\n').join('')+'];\nconst FACT_KINDS = '+JSON.stringify(FK)+';\nconst WORDS = '+JSON.stringify(words)+';\n// For the games in games.js\nconst PARTY = '+JSON.stringify(PARTY).replace(/(\],|",)(?=["\[])/g,'$1\n')+';\n');
console.log('quiz',Q.length,'| bluff',F.length,'| words',had.size,Object.entries(words).map(([k,v])=>k+' '+v.length).join(', '),'| sports left out',sport);console.log(report.join('\n'));
console.log('longest quiz question',Math.max(...Q.map(x=>x.row[0].length)),'bluff',Math.max(...F.map(x=>x.q.length)));
if(process.argv[2])for(const x of mix(Q).slice(0,25))console.log(x.row.join(' | '));
