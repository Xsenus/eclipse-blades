'use strict';

const beaconSpec={reach:260, radius:70, height:45, delay:.6, damage:18, push:290};
const thunderSpec={wind:.5, end:.94, advance:96, range:225, height:55, damage:20, guardDamage:28, breaker:true, push:510};
const crescentSpec={offset:72, reach:780, speed:900, radius:44, delay:.2, damage:13, push:75};
const geyserSpec={wind:.6, end:.99, radius:94, height:250, damage:24, launch:640, push:165};
const aegisSpec={wind:.5, end:.94, guard:.4, range:220, boostRange:290, height:152, damage:11, boostDamage:26, push:460};
const fansSpec={wind:.3, second:.625, end:.99, advance:300, range:210, finishRange:244, height:152, damage:11, finishDamage:17, push:85, stun:.16};
const ridgeSpec={wind:.45, end:.95, offset:50, speed:720, reach:850, radius:46, height:82, damage:22, chip:5, push:410, launch:330};
const diveSpec={wind:.65, end:1.05, apex:.35, peak:216, reach:620, radius:90, height:110, damage:25, push:420, launch:420};
const phantomSpec={wind:.3, end:.56, retreat:165, delay:.4, range:540, height:132, damage:23, push:375};
const hammerSpec={wind:.4, end:.86, hold:.3, radius:260, height:100, damage:18, push:340, launch:250};
const hotHammerSpec={wind:.7, end:1.16, radius:335, height:125, damage:29, push:580, launch:480, breaker:true};
const thornSpec={wind:.275, end:.68, offset:84, speed:1200, reach:900, radius:36, y:94, height:106, damage:16, push:0, stun:0, root:1.05};
const tempoSpec={wind:.3, open:.4, close:.85, end:.95, range:300, height:152, damage:12, push:95, stun:.16};
const tempoFinish={wind:1, end:1.35, range:500, height:152, damage:18, push:430, launch:250};
const hourglassSpec={wind:.4, end:.85, range:440, height:168, damage:12, push:80, stun:.19, delay:1.35};
const sandBurst={damage:16, push:240, launch:210};
const harpoonSpec={wind:.3, end:.85, offset:75, reach:700, speed:1800, radius:35, y:94, height:108,
  gap:155, reel:.2, damage:14, stun:.7, push:0};
const icebreakerSpec={wind:.675, end:1.15, armorStart:.075, armorEnd:.45, range:285, height:74,
  damage:25, push:550, launch:405, breaker:true};
const slideSpec={start:.2, wind:.6, lowEnd:.7, end:1.05, advance:510, range:190, height:84,
  damage:23, push:310, launch:540};
const mineSpec={wind:.325, end:.75, reach:240, radius:108, height:58, delay:.5, life:3.5,
  damage:22, push:220, launch:410};
const wheelSpec={start:.15, wind:.85, end:1.2, advance:540, peak:228, range:188, height:145,
  damage:24, push:320, launch:350};
const trumpSpec={mark:.225, drop:.55, wind:.775, end:1.15, radius:110, damage:23, push:295};
const gearSpec={wind:.325, end:.75, offset:45, reach:1000, radius:44, height:74, speed:600,
  boostAt:300, boostSpeed:1320, damage:15, boostDamage:25, push:175};
const pistonSpec={wind:.35, end:.81, range:248, height:138, damage:18, push:0, launch:245,
  stun:.33, travel:300, duration:.25, wallDamage:9};
const recallSpec={start:.15, wind:.45, back:.85, end:1.05, advance:430, range:200, height:145,
  damage:22, push:150};
const chimeSpec={wind:.4, end:.8, speed:960, reach:600, radius:42, height:82,
  damage:19, boostDamage:28, push:270};
const cannonSpec={wind:.25, end:.7, offset:72, speed:960, radius:40, bounce:304, second:456,
  damage:15, boostDamage:25, push:225};
const anchorSpec={guard:.1, close:.65, wind:.675, end:1.125, range:255, height:148, damage:24,
  push:430, launch:280, reflectRange:104, reflectSpeed:1320, reflectDamage:28};
const falconSpec={wind:.175, end:.7, turn:.25, dive:.2, reach:800, radius:96, height:190, damage:23, push:260};
const clawSpec={guard:.1, wind:.575, end:1.025, range:230, height:245, damage:21, airDamage:26,
  boostWind:.775, boostDamage:29, advance:375, push:240, launch:560};
const pearlSpec={wind:.25, end:.7, offset:78, reach:510, speed:720, radius:130, height:145, y:92,
  damage:24, manualDamage:22, arm:180, push:320, launch:340};
// The warning, the camera and the opponent all see the same blast point.
// A tap during hitstop takes effect on the next moving tick, never behind the orb.
function pearlTarget(p,o) {
  const r=p.pearl,dir=r ? r.dir:Math.sign(o.x-p.x)||p.dir;
  const start=r ? r.start:p.x;
  const end=r ? r.end:Math.min(1245,Math.max(35,start+dir*pearlSpec.reach));
  if (!p.pearlQueued) return end;
  const next=r ? Math.abs(r.x-start)+pearlSpec.speed/120:0;
  return start+dir*Math.min(Math.abs(end-start),Math.max(pearlSpec.arm,next));
}
const surgeSpec={start:.125, wind:.325, second:.625, end:1.025, advance:90, range:220, finishRange:340,
  height:145, damage:10, finishDamage:12, boostDamage:17, push:110, stun:.2};
const railSpec={aim:.25, wind:.5, end:.93, near:450, far:620, range:1080, y:125, height:110,
  damage:15, boostDamage:26, push:280};
const grappleSpec={wind:.5, end:1.25, range:238, height:42, duration:.4, peak:160, landing:260,
  breaker:true, damage:25, push:225, stun:.32};
const wyrmSpec={wind:.35, end:.95, interval:.2, offsets:[255,505,755], radius:120, height:105, damages:[16,21,27]};
function wyrmCenters(x,dir) {
  // Keep the first column usable in a corner. Never stack distant ones
  // against the same wall once their entire footprint is off the stage.
  const xs=[];
  for (const offset of wyrmSpec.offsets) {
    const center=x+dir*offset;
    if (xs.length && (center<70-wyrmSpec.radius || center>1210+wyrmSpec.radius)) break;
    xs.push(Math.max(70,Math.min(1210,center)));
  }
  return xs;
}
const roarSpec={guard:.075, close:.425, wind:.55, end:1, range:300, boostRange:385, height:132,
  damage:21, boostDamage:29, push:420, launch:250};
const drawSpec={wind:.225, open:.32, close:.54, auto:.65, end:1.05, recovery:.4,
  range:1080, height:110, y:120, damage:16, boostDamage:27, push:315};
const ramSpec={start:.25, wind:.75, end:1.15, recovery:.4, advance:600, speed:1200,
  range:160, height:105, boostAt:320, damage:18, boostDamage:27, push:445, launch:325};
const javelinSpec={mark:.15, throw:.25, wind:.65, end:1.05, reach:760, radius:135, core:58,
  damage:16, coreDamage:25, push:270, launch:210};
const stompSpec={wind:.3, open:.35, close:.8, end:.9, range:260, height:84, damage:13, push:175, stun:.18};
const stompWave={wind:.9, end:1.35, offset:60, radius:60, range:620, speed:1500, height:90,
  damage:17, push:410, launch:355};
const scarabSpec={wind:.25, end:.7, offset:60, reach:780, speed:900, radius:48,
  y:42, rise:300, peak:480, land:660, height:178, damage:16, boostDamage:26, push:220};
const jawsSpec={start:.15, wind:.55, land:.65, end:1, advance:320, range:200,
  peak:130, height:210, damage:20, boostDamage:29, push:435, launch:230};
const graffitiSpec={wind:.325, end:.8, reach:580, height:55, life:2.5, fade:.25,
  damage:21, push:80, slow:1.25, speedScale:.45};
const uppercutSpec={start:.15, wind:.4, end:.85, advance:150, range:190, height:325,
  damage:21, boostDamage:30, push:340, launch:570};
const flockSpec={wind:.3, end:.75, offset:80, reach:800, radius:54, speed:960,
  y:108, height:125, damage:18, heal:8, push:210};
const vaultSpec={wind:.425, end:.95, offset:80, reach:510, duration:.55, radius:46,
  ground:145, height:62, damage:25, splashDamage:14, push:410, launch:300};
const bunnySpec={wind:.30, end:.8, offset:70, first:270, second:460, hop:.30, leap:.45,
  low:85, high:155, radius:44, damage:16, boostDamage:29, push:225, launch:210};
const springSpec={wind:.325, end:1, offset:85, reach:640, radius:45, speed:1800, back:2400,
  boostAt:520, y:110, height:125, damage:18, boostDamage:28, push:310, launch:145};
const pepperSpec={wind:.30, end:1.10, offset:85, reach:490, duration:.60, open:.30, close:.80,
  radius:145, height:120, damage:18, boostDamage:28, push:245, launch:215};
const wokSpec={start:.125, wind:.375, end:.85, advance:140, range:200, height:170,
  damage:20, guardDamage:28, breaker:true, push:365, launch:595};
const prismSpec={wind:.25, end:1.20, offset:80, reach:680, speed:1200, radius:45, height:125,
  y:110, open:.60, close:1.05, back:1.10, damage:14, returnDamage:24, repeatDamage:18, push:95};
const shellSpec={start:.2, wind:.8, end:1.2, recovery:.4, advance:720, speed:1200,
  range:145, height:84, unroll:.125, boostAt:360, damage:18, boostDamage:26, push:360, launch:330};
const pollenSpec={wind:.25, end:.75, offset:80, reach:720, speed:600, slow:300, radius:150, core:65,
  trigger:120, delay:.4, y:100, height:145, damage:18, manualDamage:24, coreDamage:32, push:255, launch:215};
const antlerSpec={wind:.375, end:1.2, range:245, height:55, duration:.5, peak:215, landing:210,
  breaker:true, damage:26, push:165, stun:.32};
const lensSpec={wind:.2, end:1.15, sweep:.75, near:110, range:860, radius:118, core:58, height:235,
  damage:18, boostDamage:29, push:340};
// The floor mark, button and hit test share one point even near a wall.
function lensCenter(p,t=p.time) {
  const s=lensSpec,u=Math.min(1,Math.max(0,(t-s.wind)/s.sweep));
  return Math.min(1210,Math.max(70,p.x+p.dir*(s.near+(s.range-s.near)*u)));
}
function lensZone(p,o,x=lensCenter(p)) {
  if (o.y>lensSpec.height) return 0;
  const gap=Math.abs(o.x-x);
  return gap<=lensSpec.core+1e-9 ? 2:gap<=lensSpec.radius+1e-9 ? 1:0;
}
const heroes = [
  { id:'reina', portrait:'p0', sheet:'f0', ability:'lunge', aiRange:790,
    name:'Рэйна', title:'Проводница', color:'#35eaff', speed:335, power:1,
    special:'Молния', skill:'Мгновенный выпад на пол-арены. Сближает с противником и подбрасывает его.' },
  { id:'tai', portrait:'p1', sheet:'f1', ability:'volley', aiRange:1280,
    name:'Тай', title:'Контрабандист', color:'#ffbc26', speed:365, power:.94,
    special:'Солнечный залп', skill:'Выпускает три плазменных снаряда подряд. Достают даже через всю арену.' },
  { id:'vespa', portrait:'p2', sheet:'f2', ability:'warp', aiRange:1280,
    name:'Веспа', title:'Ловчая', color:'#d580ff', speed:355, power:.96,
    special:'Изнанка', skill:'Переносится за спину врага и наносит удар в упор. Обходит блок.' },
  { id:'ion', portrait:'p3', sheet:'f3', ability:'heal', aiRange:370,
    name:'Ион-7', title:'Страж архива', color:'#85ff72', speed:305, power:1.04,
    special:'Перезагрузка', skill:'Восстанавливает 16 здоровья и отталкивает врага волной энергии.' },
  { id:'orren', portrait:'p4', sheet:'f4', ability:'quake', aiRange:485,
    name:'Оррен', title:'Адмирал', color:'#549aff', speed:290, power:1.12,
    special:'Ледолом', skill:'Удар по земле пробивает блок в широком радиусе. Спасает прыжок.' },
  { id:'nox', portrait:'p5', sheet:'f5', ability:'pull', aiRange:1280,
    name:'Нокс', title:'Хранитель тени', color:'#ff3647', speed:310, power:1.06,
    special:'Затмение', skill:'Притягивает врага издалека и оглушает, открывая его для серии ударов.' },
  { id:'saira', portrait:'p6', sheet:'f6', ability:'beacon', aiRange:beaconSpec.reach+beaconSpec.radius,
    name:'Сайра', title:'Смотрительница огней', color:'#4fffc9', speed:324, power:1,
    special:'Швартов', skill:'Ставит маяк перед собой. Уйди из треугольника до третьего гудка или сбей маяк ударом по Сайре.' },
  { id:'raik', portrait:'p7', sheet:'f7', ability:'thunder', aiRange:thunderSpec.advance+thunderSpec.range,
    name:'Райк', title:'Страж грозы', color:'#ffbf47', speed:298, power:1.08,
    special:'Громовой раскол', skill:'Шагает вперёд и раскалывает землю тесаком. Пробивает блок с добавочным уроном. Прыгни или парируй на вспышке.' },
  { id:'lumi', portrait:'p8', sheet:'f8', ability:'crescent', aiRange:crescentSpec.reach+crescentSpec.radius,
    name:'Люми', title:'Танцовщица ветра', color:'#d495ff', speed:370, power:.94,
    special:'Воздушный серп', skill:'Бросает серп, который возвращается низко над землёй. Держи блок до второго прохода или погаси серп парированием.' },
  { id:'neri', portrait:'p9', sheet:'f9', ability:'geyser', aiRange:1280,
    name:'Нэри', title:'Ловчая прилива', color:'#39ffe0', speed:348, power:.97,
    special:'Гейзер', skill:'Струя подбрасывает врага над меткой. Выйди из круга, поставь блок или сбей замах Нэри.' },
  { id:'bast', portrait:'p10', sheet:'f10', ability:'aegis', aiRange:aegisSpec.boostRange,
    name:'Баст', title:'Солнечный страж', color:'#ff9947', speed:306, power:1.06,
    special:'Ответ солнца', skill:'Щит ловит один удар и усиливает ответную волну. Отступи или подожди, пока щит погаснет.' },
  { id:'rin', portrait:'p11', sheet:'f11', ability:'fans', aiRange:fansSpec.advance+fansSpec.range,
    name:'Рин', title:'Лисица в маске', color:'#ff4760', speed:372, power:.95,
    special:'Алый веер', skill:'Рывок и два взмаха веером. Держи блок до конца или перебей второй взмах быстрым ударом.' },
  { id:'golem', portrait:'p12', sheet:'f12', ability:'ridge', aiRange:ridgeSpec.reach+ridgeSpec.radius,
    name:'Гран', title:'Нефритовый голем', color:'#76ffd0', speed:282, power:1.1,
    special:'Каменный вал', skill:'Удар кулаком поднимает волну шипов. Перепрыгни её или парируй. Блок пропускает 5 урона.' },
  { id:'astra', portrait:'p13', sheet:'f13', ability:'dive', aiRange:diveSpec.reach+diveSpec.radius,
    name:'Астра', title:'Штурман', color:'#ffc443', speed:354, power:1,
    special:'Звездопад', skill:'Взмывает на крыльях и бьёт копьём по метке. Выйди из круга, прыгни или поставь блок.' },
  { id:'echo', portrait:'p14', sheet:'f14', ability:'phantom', aiRange:phantomSpec.range,
    name:'Эхо', title:'Хранитель призм', color:'#cb8aff', speed:338, power:.98,
    special:'Двойник', skill:'Отступает и оставляет двойника. Иллюзия бьёт один раз, даже если ранить Эхо. Прыгни или парируй.' },
  { id:'magn', portrait:'p15', sheet:'f15', ability:'forgeHammer', aiRange:hotHammerSpec.radius,
    name:'Магн', title:'Меха-кузнец', color:'#ff7531', speed:290, power:1.1,
    special:'Горн', skill:'Касание — удар вокруг себя. Удерживай 0,3 с, чтобы пробить блок. От раскалённого молота спасут прыжок или парирование.' },
  { id:'iva', portrait:'p16', sheet:'f16', ability:'thorn', aiRange:thornSpec.reach+thornSpec.radius,
    name:'Ива', title:'Лесная лучница', color:'#83ff9c', speed:363, power:.94,
    special:'Шиповник', skill:'Перепрыгни стрелу или поставь блок. При попадании лозы удержат на месте, но можно бить и защищаться.' },
  { id:'zar', portrait:'p17', sheet:'f17', ability:'tempo', aiRange:tempoFinish.range,
    name:'Зар', title:'Клинок пустыни', color:'#ffbe45', speed:345, power:1,
    special:'Второй такт', skill:'Отпусти молнию и нажми ещё раз на вспышке. Второй удар достаёт дальше. От обоих спасает блок.' },
  { id:'veya', portrait:'p18', sheet:'f18', ability:'hourglass', aiRange:hourglassSpec.range,
    name:'Вея', title:'Хранительница часов', color:'#cb94ff', speed:321, power:1,
    special:'Пески времени', skill:'Блок защищает от метки. Если она появилась, ударь Вею за 1,35 с или сделай рывок в миг взрыва.' },
  { id:'siv', portrait:'p19', sheet:'f19', ability:'harpoon', aiRange:harpoonSpec.reach+harpoonSpec.radius,
    name:'Сив', title:'Охотница фьордов', color:'#54f1ff', speed:351, power:1,
    special:'Гарпун', skill:'Подтяни врага издали и сразу бей быстрым ударом. Трос можно перепрыгнуть, заблокировать или парировать.' },
  { id:'ulf', portrait:'p20', sheet:'f20', ability:'icebreaker', aiRange:icebreakerSpec.range,
    name:'Ульф', title:'Северный волк', color:'#ff994b', speed:295, power:1,
    special:'Ледокол', skill:'Пока сияет броня, один обычный удар ранит Ульфа, но не собьёт замах. Ударь дважды или перепрыгни раскол.' },
  { id:'kira', portrait:'p21', sheet:'f21', ability:'slide', aiRange:slideSpec.advance+slideSpec.range,
    name:'Кира', title:'Гонщица крыш', color:'#42fbd7', speed:375, power:1,
    special:'Подкат', skill:'Проскользни под залпом, стрелой или гарпуном и подбрось врага клинком. Против подката помогут блок или прыжок.' },
  { id:'volt', portrait:'p22', sheet:'f22', ability:'mine', aiRange:mineSpec.reach+mineSpec.radius,
    name:'Вольт', title:'Ловчий сети', color:'#ff598a', speed:320, power:1,
    special:'Мина', skill:'Оставь мину в двух шагах впереди. Через полсекунды она взведётся на 3,5 с. Перепрыгни её или поставь блок.' },
  { id:'lyra', portrait:'p23', sheet:'f23', ability:'wheel', aiRange:wheelSpec.advance+wheelSpec.range,
    name:'Лира', title:'Воздушная гимнастка', color:'#ffb536', speed:368, power:1,
    special:'Колесо', skill:'Перелети через низкую атаку и ударь обручем при приземлении. Против Лиры держи блок или отойди.' },
  { id:'felix', portrait:'p24', sheet:'f24', ability:'trump', aiRange:1280,
    name:'Феликс', title:'Иллюзионист', color:'#62eaff', speed:330, power:1,
    special:'Козырь', skill:'Карта падает с неба и достаёт даже в прыжке. Выйди из отмеченной полосы или поставь блок.' },
  { id:'ruta', portrait:'p25', sheet:'f25', ability:'gear', aiRange:gearSpec.reach+gearSpec.radius,
    name:'Рута', title:'Механик', color:'#ffaf3e', speed:346, power:1,
    special:'Маховик', skill:'Пускает по полу шестерню. После разгона урон растёт с 15 до 25. Перепрыгни её или поставь блок.' },
  { id:'bron', portrait:'p26', sheet:'f26', ability:'piston', aiRange:pistonSpec.range,
    name:'Брон', title:'Машинист', color:'#51f4ff', speed:306, power:1,
    special:'Поршень', skill:'Удар сжатым воздухом наносит 18 урона и отбрасывает врага. Удар о стену добавляет ещё 9. Спасут блок или прыжок.' },
  { id:'aya', portrait:'p27', sheet:'f27', ability:'recall', aiRange:recallSpec.advance+recallSpec.range,
    name:'Ая', title:'Лисья воительница', color:'#ff784f', speed:366, power:1,
    special:'Лисий след', skill:'Совершает рывок, бьёт нагинатой и возвращается к огню. Поставь блок и ответь быстрым ударом, чтобы сорвать возврат.' },
  { id:'goro', portrait:'p28', sheet:'f28', ability:'chime', aiRange:chimeSpec.reach,
    name:'Горо', title:'Монах', color:'#58ffe1', speed:313, power:1,
    special:'Набат', skill:'Шлёт низкую волну в обе стороны. Поглотив Маховик, волна наносит 28 урона вместо 19. Перепрыгни её или поставь блок.' },
  { id:'kess', portrait:'p29', sheet:'f29', ability:'cannon', aiRange:cannonSpec.offset+cannonSpec.bounce+cannonSpec.second+cannonSpec.radius,
    name:'Кэсс', title:'Капитан', color:'#ff557c', speed:349, power:1,
    special:'Рикошет', skill:'Стреляет ядром по дуге. После отскока от палубы урон растёт с 15 до 25. Перепрыгни ядро или поставь блок.' },
  { id:'brig', portrait:'p30', sheet:'f30', ability:'anchor', aiRange:anchorSpec.range,
    name:'Бриг', title:'Водолаз', color:'#54ffd8', speed:295, power:1,
    special:'Волнорез', skill:'Бьёт якорем вблизи. Пока якорь светится, отражает ядро Кэсс на 28 урона. От удара и отражения спасает блок.' },
  { id:'yara', portrait:'p31', sheet:'f31', ability:'falcon', aiRange:falconSpec.reach+falconSpec.radius,
    name:'Яра', title:'Сокольничая', color:'#ff8d4d', speed:350, power:1,
    special:'Соколиный круг', skill:'Сокол перелетает врага и пикирует на метку на обратном пути. Уйди рывком или поставь блок.' },
  { id:'tar', portrait:'p32', sheet:'f32', ability:'claw', aiRange:clawSpec.range,
    name:'Тар', title:'Воин-ягуар', color:'#acf344', speed:344, power:1,
    special:'Коготь', skill:'Бьёт снизу вверх и сильнее ранит в воздухе. Если при замахе отбить сокола, Тар бросится вперёд. Удар можно блокировать.' },
  { id:'mari', portrait:'p33', sheet:'f33', ability:'pearl', aiRange:pearlSpec.reach+pearlSpec.radius,
    name:'Мари', title:'Ловец жемчуга', color:'#ff839c', speed:350, power:1,
    special:'Жемчужина', skill:'Жемчужина пролетает сквозь врага и взрывается вдали. Вблизи нажми молнию дважды. От взрыва спасает блок.' },
  { id:'kai', portrait:'p34', sheet:'f34', ability:'surge', aiRange:surgeSpec.advance+surgeSpec.finishRange,
    name:'Кай', title:'Страж рифа', color:'#44f6ee', speed:326, power:1,
    special:'Прибой', skill:'Шаг с трезубцем и волна. Если выпад попал, волна сильнее. Даже после выпада можно успеть поставить блок.' },
  { id:'vega', portrait:'p35', sheet:'f35', ability:'rail', aiRange:railSpec.range,
    name:'Вега', title:'Пилот', color:'#52ffda', speed:356, power:1,
    special:'Точный луч', skill:'Луч наносит 26 урона в зоне прицела и 15 за её пределами. Перепрыгни луч или поставь блок.' },
  { id:'atlas', portrait:'p36', sheet:'f36', ability:'grapple', aiRange:grappleSpec.range,
    name:'Атлас', title:'Тяжёлый робот', color:'#ff983d', speed:308, power:1,
    special:'Захват', skill:'Поднимает соперника и бросает на землю даже сквозь блок. Отойди, подпрыгни или парируй на вспышке.' },
  { id:'lin', portrait:'p37', sheet:'f37', ability:'wyrm', aiRange:wyrmSpec.offsets[2]+wyrmSpec.radius,
    name:'Линь', title:'Повелительница драконов', color:'#4dffd1', speed:348, power:1,
    special:'Змей', skill:'Три столба огня бьют по очереди. Попадает только один, дальний сильнее всех. Прыгни или поставь блок.' },
  { id:'shen', portrait:'p38', sheet:'f38', ability:'roar', aiRange:roarSpec.range,
    name:'Шэнь', title:'Белый лев', color:'#ff9b44', speed:338, power:1,
    special:'Рык', skill:'Во время замаха поглощает один обычный удар и усиливает волну. Подожди в блоке или сбей замах спецприёмом.' },
  { id:'jess', portrait:'p39', sheet:'f39', ability:'draw', aiRange:drawSpec.range,
    name:'Джесси', title:'Стрелок', color:'#ffb63d', speed:332, power:1,
    special:'Дуэль', skill:'Отпусти молнию на золотой вспышке, чтобы нанести 27 урона. Касание и передержка дают 16. Пулю можно блокировать.' },
  { id:'hank', portrait:'p40', sheet:'f40', ability:'ram', aiRange:ramSpec.advance+ramSpec.range,
    name:'Хэнк', title:'Бронированный бизон', color:'#43edff', speed:316, power:1,
    special:'Таран', skill:'Вблизи бьёт рогами, а с разбега пробивает блок. Перепрыгни Таран или парируй на подлёте.' },
  { id:'rhea', portrait:'p41', sheet:'f41', ability:'javelin', aiRange:javelinSpec.reach+javelinSpec.radius,
    name:'Рея', title:'Копейщица', color:'#6deaff', speed:351, power:1,
    special:'Громовержец', skill:'Копьё зовёт молнию. В центре метки она наносит 25 урона, по краям 16. Уйди рывком или поставь блок.' },
  { id:'minos', portrait:'p42', sheet:'f42', ability:'stomp', aiRange:stompWave.range,
    name:'Минос', title:'Минотавр', color:'#ff8942', speed:325, power:1,
    special:'Топот', skill:'Бьёт копытом вблизи. Нажми молнию ещё раз на ×2, чтобы пустить волну даже после промаха. Прыгни или поставь блок.' },
  { id:'nefra', portrait:'p43', sheet:'f43', ability:'scarab', aiRange:scarabSpec.reach+scarabSpec.radius,
    name:'Нефра', title:'Жрица солнца', color:'#50ffe3', speed:353, power:1,
    special:'Скарабей', skill:'Жук летит низко и взмывает на средней дистанции. На взлёте он наносит 26 урона вместо 16. Поставь блок или уйди рывком.' },
  { id:'sebek', portrait:'p44', sheet:'f44', ability:'jaws', aiRange:jawsSpec.advance+jawsSpec.range,
    name:'Себек', title:'Страж Нила', color:'#55f59b', speed:322, power:1,
    special:'Мёртвая хватка', skill:'Бросается вперёд и кусает. По падающей цели урон растёт с 20 до 29. Встреть наскок блоком или парируй укус.' },
  { id:'zoe', portrait:'p45', sheet:'f45', ability:'graffiti', aiRange:graffitiSpec.reach,
    name:'Зои', title:'Уличная художница', color:'#ff509a', speed:350, power:.91,
    special:'Граффити', skill:'Полоса краски один раз наносит 19 урона и замедляет ходьбу на 1,25 с. Поставь блок или проскочи рывком.' },
  { id:'roc', portrait:'p46', sheet:'f46', ability:'uppercut', aiRange:uppercutSpec.advance+uppercutSpec.range,
    name:'Рок', title:'Боксёр', color:'#42f4ee', speed:344, power:1,
    special:'Апперкот', skill:'Подбрось соперника ударом с шагом вперёд. На подъёме прыжка урон растёт с 21 до 30. Заблокируй удар или парируй.' },
  { id:'eliza', portrait:'p47', sheet:'f47', ability:'flock', aiRange:flockSpec.reach+flockSpec.radius,
    name:'Элиза', title:'Вампирша', color:'#ff426f', speed:342, power:.88,
    special:'Ночной рой', skill:'Летучие мыши наносят 16 урона и возвращают до 8 здоровья. Перепрыгни рой или поставь блок, чтобы не дать Элизе исцелиться.' },
  { id:'grim', portrait:'p48', sheet:'f48', ability:'vaultFall', aiRange:vaultSpec.reach+vaultSpec.ground,
    name:'Грим', title:'Горгулья', color:'#53f5e2', speed:325, power:1,
    special:'Каменный свод', skill:'Прямое попадание глыбой наносит 25 урона. При промахе по полу разлетаются осколки на 14 урона. Подойди ближе или блокируй.' },
  { id:'nina', portrait:'p49', sheet:'f49', ability:'bunny', aiRange:bunnySpec.offset+bunnySpec.first+bunnySpec.second+bunnySpec.radius,
    name:'Нина', title:'Мастерица игрушек', color:'#ff899f', speed:350, power:.91,
    special:'Заводной заяц', skill:'Заяц прыгает дважды. На первом прыжке он наносит 15 урона, на втором 26. Заблокируй его или проскочи рывком.' },
  { id:'otto', portrait:'p50', sheet:'f50', ability:'spring', aiRange:springSpec.reach+springSpec.radius,
    name:'Отто', title:'Механический медведь', color:'#5befff', speed:330, power:.96,
    special:'Пружинный кулак', skill:'Перчатка на пружине наносит 17 урона вблизи и 27 на пределе хода. Перепрыгни её или парируй, чтобы оглушить Отто.' },
  { id:'rosa', portrait:'p51', bannerTop:30, sheet:'f51', ability:'pepper', aiRange:pepperSpec.reach+pepperSpec.radius,
    name:'Роза', title:'Шеф-повар', color:'#ff6445', speed:355, power:.96,
    special:'Огненный перец', skill:'Перец взрывается при падении. На ×2 нажми молнию ещё раз, чтобы усилить взрыв с 17 до 27 урона. Выйди из круга или блокируй.' },
  { id:'bao', portrait:'p52', bannerTop:12, sheet:'f52', ability:'wok', aiRange:wokSpec.advance+wokSpec.range,
    name:'Бао', title:'Панда-повар', color:'#6decc5', speed:332, power:1,
    special:'Удар воком', skill:'Выпад с подбрасыванием наносит 20 урона. Против обычного блока урон растёт до 28. Парируй удар или отступи.' },
  { id:'ameta', portrait:'p53', bannerTop:103, sheet:'f53', ability:'prism', aiRange:prismSpec.reach+prismSpec.radius,
    name:'Амета', title:'Чародейка', color:'#db80ff', speed:318, power:.93,
    special:'Призма', skill:'Вперёд — 13 урона, на возврате — 22. Жми молнию на ×2 для второго удара (+17). Парирование разбивает призму.' },
  { id:'onyx', portrait:'p54', bannerTop:99, sheet:'f54', ability:'shell', aiRange:shellSpec.advance+shellSpec.range,
    name:'Оникс', title:'Броненосец', color:'#44ffb7', speed:322, power:1,
    special:'Нефритовый каток', skill:'Панцирь прокатывается под высокими снарядами. Вблизи наносит 18 урона, после разгона — 26. Перепрыгни или блокируй.' },
  { id:'mira', portrait:'p55', bannerTop:95, sheet:'f55', ability:'pollen', aiRange:pollenSpec.reach+pollenSpec.radius,
    name:'Мирабель', title:'Лунная бабочка', color:'#63ffea', speed:323, power:.92,
    special:'Золотая пыльца', skill:'Облако замедляется у цели и взрывается на 17 урона. Повтори молнию в полёте для 22, в центре — 29. Поставь блок или уйди.' },
  { id:'ruby', portrait:'p56', bannerTop:99, sheet:'f56', ability:'antler', aiRange:antlerSpec.range,
    name:'Рубин', title:'Жук-олень', color:'#ff4539', speed:321, power:.93,
    special:'Бросок рогами', skill:'Ближний захват пробивает блок. Рубин перебрасывает цель за спину и наносит 24 урона при приземлении. Подпрыгни или парируй.' },
  { id:'finn', portrait:'p57', bannerTop:86, sheet:'f57', ability:'lens', aiRange:lensSpec.range+lensSpec.radius,
    name:'Финн', title:'Смотритель маяка', color:'#65f4ff', speed:316, power:1,
    special:'Луч маяка', skill:'Нажми молнию, чтобы пустить луч. Нажми снова для выстрела. Край луча наносит 18 урона, центр — 29. Блокируй вспышку.' }
];
const arenas = [
  {id:'roofs', name:'Крыши Ориса', art:'a0', thumb:'thumbs/a0'},
  {id:'fleet', name:'Кладбище флота', art:'a1', thumb:'thumbs/a1'},
  {id:'archive', name:'Ледяной архив', art:'a2', thumb:'thumbs/a2'},
  {id:'core', name:'Сердце кольца', art:'a3', thumb:'thumbs/a3'},
  {id:'dock', name:'Орбитальный док', art:'a4', thumb:'thumbs/a4'},
  {id:'garden', name:'Лунный сад', art:'a5', thumb:'thumbs/a5'},
  {id:'wharf', name:'Верфь фонарей', art:'a6', thumb:'thumbs/a6'},
  {id:'forge', name:'Грозовая кузня', art:'a7', thumb:'thumbs/a7'},
  {id:'heights', name:'Сады ветра', art:'a8', thumb:'thumbs/a8'},
  {id:'lagoon', name:'Залив медуз', art:'a9', thumb:'thumbs/a9'},
  {id:'sun', name:'Храм солнца', art:'a10', thumb:'thumbs/a10'},
  {id:'festival', name:'Ночь фонарей', art:'a11', thumb:'thumbs/a11'},
  {id:'jade', name:'Спящий колосс', art:'a12', thumb:'thumbs/a12'},
  {id:'clouds', name:'Облачный порт', art:'a13', thumb:'thumbs/a13'},
  {id:'prism', name:'Грот эха', art:'a14', thumb:'thumbs/a14'},
  {id:'caldera', name:'Сердце горы', art:'a15', thumb:'thumbs/a15'},
  {id:'grove', name:'Звёздная роща', art:'a16', thumb:'thumbs/a16'},
  {id:'sungate', name:'Врата солнца', art:'a17', thumb:'thumbs/a17'},
  {id:'clocktower', name:'Башня часов', art:'a18', thumb:'thumbs/a18'},
  {id:'fjord', name:'Ледяной фьорд', art:'a19', thumb:'thumbs/a19'},
  {id:'wolfhall', name:'Зал волка', art:'a20', thumb:'thumbs/a20'},
  {id:'neon', name:'Неоновый проспект', art:'a21', thumb:'thumbs/a21'},
  {id:'reactor', name:'Узел сети', art:'a22', thumb:'thumbs/a22'},
  {id:'ring', name:'Манеж луны', art:'a23', thumb:'thumbs/a23'},
  {id:'carnival', name:'Звёздная ярмарка', art:'a24', thumb:'thumbs/a24'},
  {id:'depot', name:'Паровозное депо', art:'a25', thumb:'thumbs/a25'},
  {id:'express', name:'Крыша экспресса', art:'a26', thumb:'thumbs/a26'},
  {id:'shrine', name:'Мост фонарей', art:'a27', thumb:'thumbs/a27'},
  {id:'falls', name:'Нефритовый каскад', art:'a28', thumb:'thumbs/a28'},
  {id:'flagship', name:'Палуба флагмана', art:'a29', thumb:'thumbs/a29'},
  {id:'haven', name:'Тихая гавань', art:'a30', thumb:'thumbs/a30'},
  {id:'canopy', name:'Над кронами', art:'a31', thumb:'thumbs/a31'},
  {id:'cenote', name:'Лунное озеро', art:'a32', thumb:'thumbs/a32'},
  {id:'reef', name:'Коралловый риф', art:'a33', thumb:'thumbs/a33'},
  {id:'abyss', name:'Врата бездны', art:'a34', thumb:'thumbs/a34'},
  {id:'launch', name:'Космодром', art:'a35', thumb:'thumbs/a35'},
  {id:'lunar', name:'Лунная база', art:'a36', thumb:'thumbs/a36'},
  {id:'bamboo', name:'Бамбуковая роща', art:'a37', thumb:'thumbs/a37'},
  {id:'palace', name:'Дворец дракона', art:'a38', thumb:'thumbs/a38'},
  {id:'canyon', name:'Красный каньон', art:'a39', thumb:'thumbs/a39'},
  {id:'saloon', name:'Золотой салун', art:'a40', thumb:'thumbs/a40'},
  {id:'summit', name:'Вершина Олимпа', art:'a41', thumb:'thumbs/a41'},
  {id:'maze', name:'Лабиринт Миноса', art:'a42', thumb:'thumbs/a42'},
  {id:'delta', name:'Нил на закате', art:'a43', thumb:'thumbs/a43'},
  {id:'crypt', name:'Храм затмения', art:'a44', thumb:'thumbs/a44'},
  {id:'yard', name:'Двор граффити', art:'a45', thumb:'thumbs/a45'},
  {id:'rooftop', name:'Ринг на крыше', art:'a46', thumb:'thumbs/a46'},
  {id:'castle', name:'Мост над бездной', art:'a47', thumb:'thumbs/a47'},
  {id:'chapel', name:'Зал витражей', art:'a48', thumb:'thumbs/a48'},
  {id:'workshop', name:'Часовая мастерская', art:'a49', thumb:'thumbs/a49'},
  {id:'railway', name:'Игрушечный экспресс', art:'a50', thumb:'thumbs/a50'},
  {id:'bistro', name:'Открытая кухня', art:'a51', thumb:'thumbs/a51'},
  {id:'market', name:'Ночной рынок', art:'a52', thumb:'thumbs/a52'},
  {id:'geode', name:'Аметистовый грот', art:'a53', thumb:'thumbs/a53'},
  {id:'terrace', name:'Нефритовые террасы', art:'a54', thumb:'thumbs/a54'},
  {id:'lotus', name:'Озеро лотосов', art:'a55', thumb:'thumbs/a55'},
  {id:'hive', name:'Золотой улей', art:'a56', thumb:'thumbs/a56'},
  {id:'lighthouse', name:'Маяк в шторме', art:'a57', thumb:'thumbs/a57'},
  {id:'lantern', name:'Зал линзы', art:'a58', thumb:'thumbs/a58'}
];
const heroIndex=id=>heroes.findIndex(h=>h.id===id);
const arenaIndex=id=>arenas.findIndex(a=>a.id===id);
const stormRules={time:45,energy:60};
const stormLevels=[
  {id:'spark',title:'Первая искра',player:'raik',enemy:'orren',stage:'forge',
    hint:'Сблизься и нажми молнию, чтобы пробить блок.',
    goal:'Примени спецприём',report:m=>'Спецприёмы · '+m.stats[0].specials,earned:m=>m.stats[0].specials>0},
  {id:'breeze',title:'Попутный ветер',player:'lumi',enemy:'tai',stage:'heights',
    hint:'Брось серп издали и атакуй на его возврате.',
    goal:'Сохрани 50 здоровья',report:m=>'Осталось здоровья · '+m.f[0].hp,earned:m=>m.f[0].hp>=50},
  {id:'eye',title:'Глаз бури',player:'raik',enemy:'lumi',stage:'wharf',
    hint:'Перепрыгни серп и сократи дистанцию рывком.',
    goal:'Победи за 30 секунд',report:m=>'Время боя · '+Math.ceil(stormRules.time-m.time-1e-8)+' с',
    earned:m=>stormRules.time-m.time<=30+1e-8}
];
const tideLevels=[
  {id:'surf',title:'Гребень волны',player:'neri',enemy:'orren',stage:'lagoon',
    hint:'Вызови гейзер, пока Оррен занят замахом.',
    goal:'Попади гейзером',report:m=>'Попадания · '+m.stats[0].geysers,earned:m=>m.stats[0].geysers>0},
  {id:'mirror',title:'Солнечный щит',player:'bast',enemy:'reina',stage:'sun',
    hint:'Нажми молнию перед ударом Рэйны.',
    goal:'Поймай удар щитом',report:m=>'Перехваты · '+m.stats[0].catches,earned:m=>m.stats[0].catches>0},
  {id:'zenith',title:'Час зенита',player:'neri',enemy:'bast',stage:'sun',energyRate:2,
    hint:'Энергия растёт вдвое быстрее. Обмани щит.',
    goal:'Гейзер · 2 попадания',report:m=>'Попадания · '+m.stats[0].geysers,earned:m=>m.stats[0].geysers>=2}
];
const maskLevels=[
  {id:'silk',title:'Шёлковый след',player:'rin',enemy:'tai',stage:'festival',
    hint:'Подойди на пару шагов и раскрой веер.',
    goal:'Веер · 2 попадания',report:m=>'Попадания · '+m.stats[0].fans,earned:m=>m.stats[0].fans>=2},
  {id:'stone',title:'Зов камня',player:'golem',enemy:'raik',stage:'jade',
    hint:'Пусти вал, пока Райк стоит на земле.',
    goal:'Попади валом',report:m=>'Попадания · '+m.stats[0].ridges,earned:m=>m.stats[0].ridges>0},
  {id:'unmask',title:'Снять маску',player:'rin',enemy:'golem',stage:'festival',parryCharge:true,
    hint:'Нажми блок на вспышке вала. Награда — 100 энергии.',
    goal:'Парируй удар',report:m=>'Парирования · '+m.stats[0].parries,earned:m=>m.stats[0].parries>0}
];
const skyLevels=[
  {id:'flight',title:'Первый взлёт',player:'astra',enemy:'orren',stage:'clouds',
    hint:'Пикируй, пока Оррен замахивается.',
    goal:'Попади Звездопадом',report:m=>'Попадания · '+m.stats[0].dives,earned:m=>m.stats[0].dives>0},
  {id:'glass',title:'Блик в гроте',player:'echo',enemy:'rin',stage:'prism',
    hint:'Сблизься, затем выпусти двойника.',
    goal:'Ударь двойником',report:m=>'Попадания · '+m.stats[0].phantoms,earned:m=>m.stats[0].phantoms>0},
  {id:'slip',title:'На опережение',player:'astra',enemy:'echo',stage:'clouds',
    hint:'Сделай рывок навстречу выпаду двойника.',
    goal:'Пройди рывком сквозь удар',report:m=>'Точные рывки · '+m.stats[0].dodges,earned:m=>m.stats[0].dodges>0}
];
const emberLevels=[
  {id:'kiln',title:'Первый жар',player:'magn',enemy:'orren',stage:'caldera',
    hint:'Подойди и держи молнию до вспышки.',
    goal:'Попади с полным зарядом',report:m=>'Удары с зарядом · '+m.stats[0].charged,earned:m=>m.stats[0].charged>0},
  {id:'graft',title:'Живой капкан',player:'iva',enemy:'astra',stage:'grove',
    hint:'Стреляй, пока Астра на земле.',
    goal:'Свяжи врага лозами',report:m=>'Захваты лозами · '+m.stats[0].roots,earned:m=>m.stats[0].roots>0},
  {id:'wild',title:'В упор',player:'iva',enemy:'magn',stage:'grove',
    hint:'Вблизи выстрели и зажми тяжёлый удар.',
    goal:'Ударь врага в лозах',report:m=>'Удары по связанной цели · '+m.stats[0].boundHits,earned:m=>m.stats[0].boundHits>0}
];
const sandsLevels=[
  {id:'rhythm',title:'Двойной взмах',player:'zar',enemy:'vespa',stage:'sungate',
    hint:'Нажми молнию ещё раз при знаке ×2.',
    goal:'Попади вторым взмахом',report:m=>'Вторые удары · '+m.stats[0].tempoFinish,earned:m=>m.stats[0].tempoFinish>0},
  {id:'grains',title:'Последняя песчинка',player:'veya',enemy:'zar',stage:'clocktower',
    hint:'Поставь метку и отойди от клинка.',
    goal:'Дождись взрыва метки',report:m=>'Попадания взрывом · '+m.stats[0].bursts,earned:m=>m.stats[0].bursts>0},
  {id:'escape',title:'Сбить отсчёт',player:'zar',enemy:'veya',stage:'clocktower',
    openingCast:true,startGap:175,
    hint:'Дай Вее поставить метку и сразу бей.',
    goal:'Сними метку ударом',report:m=>'Снятые метки · '+m.stats[0].cleanses,earned:m=>m.stats[0].cleanses>0}
];
const northLevels=[
  {id:'tow',title:'На крючке',player:'siv',enemy:'magn',stage:'fjord',startGap:595,
    hint:'Брось гарпун издали, когда Магн откроется.',
    goal:'Подтяни Магна',report:m=>'Захваты · '+m.stats[0].harpoons,earned:m=>m.stats[0].harpoons>0},
  {id:'cleave',title:'Раскол',player:'ulf',enemy:'bast',stage:'wolfhall',startGap:215,
    hint:'Подойди и пробей блок Баста секирой.',
    goal:'Попади Ледоколом',report:m=>'Расколы · '+m.stats[0].icebreakers,earned:m=>m.stats[0].icebreakers>0},
  {id:'haul',title:'Короткий трос',player:'siv',enemy:'ulf',stage:'fjord',startGap:610,
    hint:'После броска удерживай быстрый удар.',
    goal:'Сразу продолжи ударом',report:m=>'Продолжения · '+m.stats[0].hookHits,earned:m=>m.stats[0].hookHits>0}
];
const neonLevels=[
  {id:'skid',title:'Срезать угол',player:'kira',enemy:'ulf',stage:'neon',startGap:545,
    hint:'Нажми молнию, пока Ульф держится на земле.',
    goal:'Попади подкатом',report:m=>'Подкаты · '+m.stats[0].slides,earned:m=>m.stats[0].slides>0},
  {id:'circuit',title:'Под напряжением',player:'volt',enemy:'orren',stage:'reactor',startGap:250,
    hint:'Сразу поставь мину под ноги Оррену.',
    goal:'Подорви Оррена на мине',report:m=>'Взрывы с попаданием · '+m.stats[0].mines,earned:m=>m.stats[0].mines>0},
  {id:'under',title:'Ниже искры',player:'kira',enemy:'tai',stage:'neon',startGap:640,openingCast:true,
    hint:'Нажми молнию, как только Тай начнёт залп.',
    goal:'Проскользни под залпом',report:m=>'Уходы под залпом · '+m.stats[0].slips,earned:m=>m.stats[0].slips>0}
];
const circusLevels=[
  {id:'bigtop',title:'Под куполом',player:'lyra',enemy:'volt',stage:'ring',startGap:550,
    hint:'Нажми молнию и достань Вольта обручем.',
    goal:'Попади Колесом',report:m=>'Удары обручем · '+m.stats[0].wheels,earned:m=>m.stats[0].wheels>0},
  {id:'ace',title:'Карта с неба',player:'felix',enemy:'kira',stage:'carnival',startGap:240,
    hint:'Брось карту, пока Кира сближается.',
    goal:'Попади Козырем',report:m=>'Попадания картой · '+m.stats[0].trumps,earned:m=>m.stats[0].trumps>0},
  {id:'vault',title:'Над гребнем',player:'lyra',enemy:'golem',stage:'ring',startGap:620,openingCast:true,
    hint:'Нажми молнию, когда Гран поднимет кулак.',
    goal:'Перепрыгни вал Колесом',report:m=>'Прыжки через вал · '+m.stats[0].vaults,earned:m=>m.stats[0].vaults>0}
];
const steamLevels=[
  {id:'spin',title:'Первый оборот',player:'ruta',enemy:'bron',stage:'depot',startGap:310,
    hint:'Нажми молнию, пока Брон идёт навстречу.',
    goal:'Попади Маховиком',report:m=>'Попадания · '+m.stats[0].gears,earned:m=>m.stats[0].gears>0},
  {id:'buffer',title:'До упора',player:'bron',enemy:'lyra',stage:'express',startGap:200,startCenter:950,
    hint:'Нажми молнию, пока Лира у края крыши.',
    goal:'Отбрось Лиру в стену',report:m=>'Удары о стену · '+m.stats[0].walls,earned:m=>m.stats[0].walls>0},
  {id:'fullsteam',title:'Полный ход',player:'ruta',enemy:'kira',stage:'express',startGap:900,
    hint:'Пусти шестерню издали, чтобы она разогналась.',
    goal:'Попади после разгона',report:m=>'С разгоном · '+m.stats[0].boosts,earned:m=>m.stats[0].boosts>0}
];
const foxLevels=[
  {id:'trail',title:'Огненный след',player:'aya',enemy:'ulf',stage:'shrine',startGap:570,
    hint:'Нажми молнию издали и ударь Ульфа в рывке.',
    goal:'Попади Лисьим следом',report:m=>'Удары нагинатой · '+m.stats[0].recalls,earned:m=>m.stats[0].recalls>0},
  {id:'bell',title:'Звон у воды',player:'goro',enemy:'iva',stage:'falls',startGap:225,
    hint:'Ударь в колокол, пока Ива на земле.',
    goal:'Попади Набатом',report:m=>'Попадания волной · '+m.stats[0].chimes,earned:m=>m.stats[0].chimes>0},
  {id:'resonance',title:'Резонанс',player:'goro',enemy:'ruta',stage:'shrine',startGap:560,openingCast:true,
    hint:'На «БОЙ!» пусти волну навстречу Маховику.',
    goal:'Попади усиленной волной',report:m=>'С усилением · '+m.stats[0].resonances,earned:m=>m.stats[0].resonances>0}
];
const fleetLevels=[
  {id:'skip',title:'Над палубой',player:'kess',enemy:'aya',stage:'flagship',startGap:710,
    hint:'Выстрели издали, чтобы ядро успело отскочить.',
    goal:'Попади после отскока',report:m=>'С отскоком · '+m.stats[0].bounces,earned:m=>m.stats[0].bounces>0},
  {id:'breakwater',title:'На якоре',player:'brig',enemy:'goro',stage:'haven',startGap:220,
    hint:'Ударь якорем, пока Горо рядом.',
    goal:'Попади Волнорезом',report:m=>'Удары якорем · '+m.stats[0].anchors,earned:m=>m.stats[0].anchors>0},
  {id:'returnfire',title:'Ответный огонь',player:'brig',enemy:'kess',stage:'flagship',startGap:500,openingCast:true,
    hint:'На «БОЙ!» подними якорь навстречу ядру Кэсс.',
    goal:'Попади отражённым ядром',report:m=>'Возвраты с попаданием · '+m.stats[0].returns,earned:m=>m.stats[0].returns>0}
];
const huntLevels=[
  {id:'swoop',title:'С высоты',player:'yara',enemy:'brig',stage:'canopy',startGap:320,
    hint:'Выпусти сокола, пока Бриг стоит на месте.',
    goal:'Попади соколом',report:m=>'Атаки сокола · '+m.stats[0].falcons,earned:m=>m.stats[0].falcons>0},
  {id:'talon',title:'Взмах когтей',player:'tar',enemy:'kess',stage:'cenote',startGap:220,
    hint:'Нажми молнию, пока Кэсс рядом.',
    goal:'Попади Когтем',report:m=>'Удары Когтем · '+m.stats[0].claws,earned:m=>m.stats[0].claws>0},
  {id:'ambush',title:'Из засады',player:'tar',enemy:'yara',stage:'canopy',startGap:525,openingCast:true,
    hint:'На «БОЙ!» подними когти навстречу соколу.',
    goal:'Попади после перехвата',report:m=>'С перехватом · '+m.stats[0].pounces,earned:m=>m.stats[0].pounces>0}
];
const depthsLevels=[
  {id:'glimmer',title:'Свет в воде',player:'mari',enemy:'golem',stage:'reef',startGap:620,
    hint:'Нажми молнию один раз и дождись взрыва.',
    goal:'Попади дальним взрывом',report:m=>'Дальние взрывы · '+m.stats[0].autoPearls,earned:m=>m.stats[0].autoPearls>0},
  {id:'breaker',title:'Двойной прилив',player:'kai',enemy:'yara',stage:'abyss',startGap:275,
    hint:'Начни Прибой рядом с Ярой, чтобы усилить волну.',
    goal:'Попади обоими ударами',report:m=>'Связки Прибоя · '+m.stats[0].surges,earned:m=>m.stats[0].surges>0},
  {id:'bubble',title:'Ранний взрыв',player:'mari',enemy:'kai',stage:'reef',startGap:235,
    hint:'Когда бой начнётся, дважды нажми молнию.',
    goal:'Взорви жемчужину вблизи',report:m=>'Досрочные взрывы · '+m.stats[0].manualPearls,earned:m=>m.stats[0].manualPearls>0}
];
const orbitLevels=[
  {id:'bullseye',title:'В яблочко',player:'vega',enemy:'golem',stage:'launch',startGap:610,
    hint:'Стреляй, пока Гран в зоне прицела.',
    goal:'Попади усиленным лучом',report:m=>'Точные попадания · '+m.stats[0].bullseyes,earned:m=>m.stats[0].bullseyes>0},
  {id:'takedown',title:'Невесомость',player:'atlas',enemy:'tar',stage:'lunar',startGap:210,
    hint:'Схвати Тара вблизи, пока он на земле.',
    goal:'Брось Тара на землю',report:m=>'Броски · '+m.stats[0].grapples,earned:m=>m.stats[0].grapples>0},
  {id:'horizon',title:'За горизонтом',player:'vega',enemy:'atlas',stage:'launch',startGap:940,
    hint:'Стреляй до того, как Атлас войдёт в зону прицела.',
    goal:'Попади дальше прицела',report:m=>'Дальние попадания · '+m.stats[0].longShots,earned:m=>m.stats[0].longShots>0}
];
const dragonLevels=[
  {id:'jade',title:'Нефритовый огонь',player:'lin',enemy:'golem',stage:'bamboo',startGap:350,
    hint:'Призови Змея, пока Гран у первой метки.',
    goal:'Попади столбом огня',report:m=>'Попадания Змеем · '+m.stats[0].wyrms,earned:m=>m.stats[0].wyrms>0},
  {id:'lion',title:'Голос льва',player:'shen',enemy:'tar',stage:'palace',startGap:210,
    hint:'Нажми молнию, пока Тар рядом.',
    goal:'Попади Рыком',report:m=>'Попадания Рыком · '+m.stats[0].roars,earned:m=>m.stats[0].roars>0},
  {id:'spire',title:'Третья печать',player:'lin',enemy:'atlas',stage:'bamboo',startGap:870,
    hint:'Вызови Змея издали, пока Атлас у третьей метки.',
    goal:'Попади третьим столбом',report:m=>'Дальние попадания · '+m.stats[0].spires,earned:m=>m.stats[0].spires>0}
];
const westLevels=[
  {id:'quick',title:'Первый выстрел',player:'jess',enemy:'golem',stage:'canyon',startGap:580,
    hint:'Коснись молнии на сигнале «БОЙ!», чтобы выстрелить.',
    goal:'Попади из револьвера',report:m=>'Попадания · '+m.stats[0].draws,earned:m=>m.stats[0].draws>0},
  {id:'charge',title:'Удар рогами',player:'hank',enemy:'tar',stage:'saloon',startGap:210,
    hint:'Нажми молнию, пока Тар вблизи.',
    goal:'Попади Тараном',report:m=>'Попадания Тараном · '+m.stats[0].rams,earned:m=>m.stats[0].rams>0},
  {id:'stampede',title:'Во весь опор',player:'hank',enemy:'atlas',stage:'canyon',startGap:730,
    hint:'Начни Таран издалека, чтобы Хэнк успел разогнаться.',
    goal:'Попади с разбега',report:m=>'Удары с разбега · '+m.stats[0].bullRushes,earned:m=>m.stats[0].bullRushes>0}
];
const olympusLevels=[
  {id:'bolt',title:'Удар с небес',player:'rhea',enemy:'golem',stage:'summit',startGap:850,
    hint:'Брось копьё на сигнале «БОЙ!», пока Гран идёт к тебе.',
    goal:'Попади молнией',report:m=>'Попадания молнией · '+m.stats[0].javelins,earned:m=>m.stats[0].javelins>0},
  {id:'tremor',title:'Дрожь земли',player:'minos',enemy:'tar',stage:'maze',startGap:215,
    hint:'Нажми молнию вблизи, чтобы ударить копытом.',
    goal:'Попади копытом',report:m=>'Удары копытом · '+m.stats[0].stomps,earned:m=>m.stats[0].stomps>0},
  {id:'aftershock',title:'Второй толчок',player:'minos',enemy:'atlas',stage:'summit',startGap:520,
    hint:'Нажми молнию издали, отпусти и нажми ещё раз на ×2.',
    goal:'Попади второй волной',report:m=>'Попадания волной · '+m.stats[0].aftershocks,earned:m=>m.stats[0].aftershocks>0}
];
const nileLevels=[
  {id:'beetle',title:'Золотой жук',player:'nefra',enemy:'golem',stage:'delta',startGap:255,
    hint:'Нажми молнию на сигнале «БОЙ!», чтобы выпустить жука.',
    goal:'Попади скарабеем',report:m=>'Попадания жуком · '+m.stats[0].scarabs,earned:m=>m.stats[0].scarabs>0},
  {id:'bite',title:'Страж храма',player:'sebek',enemy:'tar',stage:'crypt',startGap:350,
    hint:'Нажми молнию, когда Тар в пределах наскока.',
    goal:'Попади укусом',report:m=>'Укусы · '+m.stats[0].bites,earned:m=>m.stats[0].bites>0},
  {id:'sunrise',title:'Крылья солнца',player:'nefra',enemy:'shen',stage:'delta',startGap:490,openingCast:true,
    hint:'Выпусти жука с места, пока Шэнь готовит Рык.',
    goal:'Попади на взлёте',report:m=>'Попадания на взлёте · '+m.stats[0].sunHits,earned:m=>m.stats[0].sunHits>0}
];
const streetLevels=[
  {id:'mural',title:'Первый штрих',player:'zoe',enemy:'golem',stage:'yard',startGap:450,
    hint:'Нажми молнию на сигнале «БОЙ!».',
    goal:'Попади краской',report:m=>'Попадания краской · '+m.stats[0].paints,earned:m=>m.stats[0].paints>0},
  {id:'boxing',title:'Удар снизу',player:'roc',enemy:'lyra',stage:'rooftop',startGap:250,openingCast:true,
    hint:'Нажми молнию с места и поймай Лиру на взлёте.',
    goal:'Попади Апперкотом',report:m=>'Апперкоты · '+m.stats[0].uppercuts,earned:m=>m.stats[0].uppercuts>0},
  {id:'followup',title:'Пока не высохло',player:'zoe',enemy:'roc',stage:'yard',startGap:185,openingCast:true,
    hint:'Жми молнию. После брызг зажми быстрый удар.',
    goal:'Ударь Рока в краске',report:m=>'Удары по краске · '+m.stats[0].paintHits,earned:m=>m.stats[0].paintHits>0}
];
const nocturneLevels=[
  {id:'bats',title:'На закате',player:'eliza',enemy:'golem',stage:'castle',startGap:500,
    hint:'Нажми молнию на сигнале «БОЙ!».',
    goal:'Попади роем',report:m=>'Попадания роем · '+m.stats[0].flocks,earned:m=>m.stats[0].flocks>0},
  {id:'ruins',title:'Камнепад',player:'grim',enemy:'shen',stage:'chapel',startGap:600,openingCast:true,
    hint:'Жми молнию с места. Осколки тоже ранят.',
    goal:'Попади глыбой или осколками',report:m=>'Попадания · '+m.stats[0].rocks,earned:m=>m.stats[0].rocks>0},
  {id:'drain',title:'Жажда ночи',player:'eliza',enemy:'atlas',stage:'castle',startGap:385,openingCast:true,startHP:75,
    hint:'Начни с 75 здоровья. Верни часть сил роем.',
    goal:'Вылечись роем',report:m=>'Возвращено здоровья · '+m.stats[0].drained,earned:m=>m.stats[0].drained>0}
];
const toyboxLevels=[
  {id:'windup',title:'Ключ на старт',player:'nina',enemy:'golem',stage:'workshop',startGap:240,
    hint:'Нажми молнию на сигнале «БОЙ!».',
    goal:'Попади зайцем',report:m=>'Попадания зайцем · '+m.stats[0].bunnies,earned:m=>m.stats[0].bunnies>0},
  {id:'punch',title:'Предел хода',player:'otto',enemy:'shen',stage:'railway',startGap:600,openingCast:true,
    hint:'Жми молнию с места. Издали удар сильнее.',
    goal:'Попади перчаткой',report:m=>'Удары перчаткой · '+m.stats[0].springs,earned:m=>m.stats[0].springs>0},
  {id:'leap',title:'Большой скачок',player:'nina',enemy:'atlas',stage:'workshop',startGap:650,openingCast:true,
    hint:'Запусти зайца издали на сигнале «БОЙ!».',
    goal:'Попади вторым прыжком',report:m=>'Второй прыжок · '+m.stats[0].longHops,earned:m=>m.stats[0].longHops>0}
];
const kitchenLevels=[
  {id:'spice',title:'Щепотка огня',player:'rosa',enemy:'golem',stage:'bistro',startGap:490,
    hint:'Нажми молнию на сигнале «БОЙ!».',
    goal:'Попади перцем',report:m=>'Попадания перцем · '+m.stats[0].peppers,earned:m=>m.stats[0].peppers>0},
  {id:'stir',title:'На горячем',player:'bao',enemy:'shen',stage:'market',startGap:270,openingCast:true,
    hint:'Жми молнию с места, пока Шэнь готовит Рык.',
    goal:'Попади воком',report:m=>'Удары воком · '+m.stats[0].woks,earned:m=>m.stats[0].woks>0},
  {id:'heat',title:'Двойная порция',player:'rosa',enemy:'atlas',stage:'bistro',startGap:500,openingCast:true,
    hint:'Жми молнию, отпусти и нажми ещё раз на ×2.',
    goal:'Попади усиленным перцем',report:m=>'Усиленные взрывы · '+m.stats[0].hotPeppers,earned:m=>m.stats[0].hotPeppers>0}
];
const prismLevels=[
  {id:'facet',title:'Первая грань',player:'ameta',enemy:'golem',stage:'geode',startGap:420,
    hint:'Нажми молнию на сигнале «БОЙ!».',
    goal:'Попади призмой',report:m=>'Попадания призмой · '+m.stats[0].prisms,earned:m=>m.stats[0].prisms>0},
  {id:'tumble',title:'На полном ходу',player:'onyx',enemy:'tai',stage:'terrace',startGap:640,openingCast:true,
    hint:'Жми молнию с места, катись под залпом.',
    goal:'Попади с разгона',report:m=>'С разгоном · '+m.stats[0].fastShells,earned:m=>m.stats[0].fastShells>0},
  {id:'gleam',title:'Золотой отблеск',player:'ameta',enemy:'atlas',stage:'geode',startGap:480,openingCast:true,
    hint:'Жми молнию, отпусти и повтори на ×2.',
    goal:'Задень призмой дважды',report:m=>'Двойные попадания · '+m.stats[0].doublePrisms,earned:m=>m.stats[0].doublePrisms>0}
];
const bloomLevels=[
  {id:'bud',title:'Спящий бутон',player:'mira',enemy:'atlas',stage:'lotus',startGap:400,openingCast:true,
    hint:'Жми молнию. Разбуди лотос пыльцой.',
    goal:'Попади пыльцой',report:m=>'Взрывы пыльцы · '+m.stats[0].pollens,earned:m=>m.stats[0].pollens>0},
  {id:'horn',title:'Страж улья',player:'ruby',enemy:'golem',stage:'hive',startGap:175,openingCast:true,
    hint:'Жми молнию вблизи. Защити улей от Грана.',
    goal:'Брось Грана за спину',report:m=>'Броски рогами · '+m.stats[0].antlers,earned:m=>m.stats[0].antlers>0},
  {id:'blossom',title:'Цветение',player:'mira',enemy:'ruby',stage:'lotus',startGap:440,openingCast:true,
    hint:'Жми молнию. У цели нажми ещё раз на ×2.',
    goal:'Взорви пыльцу вручную',report:m=>'Ручные взрывы · '+m.stats[0].manualPollens,earned:m=>m.stats[0].manualPollens>0}
];
const signalLevels=[
  {id:'fog',title:'Туман над рифом',player:'finn',enemy:'atlas',stage:'lighthouse',startGap:825,openingCast:true,
    hint:'Жми молнию один раз. Луч дойдёт до Атласа.',
    goal:'Попади лучом',report:m=>'Попадания лучом · '+m.stats[0].lenses,earned:m=>m.stats[0].lenses>0},
  {id:'wick',title:'Смена вахты',player:'kira',enemy:'finn',stage:'lantern',startGap:580,openingCast:true,
    hint:'Обгони луч. Сразу жми молнию для подката.',
    goal:'Сбей Финна подкатом',report:m=>'Подкаты · '+m.stats[0].slides,earned:m=>m.stats[0].slides>0},
  {id:'dawn',title:'Первый рассвет',player:'finn',enemy:'golem',stage:'lantern',startGap:510,openingCast:true,
    hint:'Жми молнию. На золотом ×2 нажми ещё раз.',
    goal:'Попади центром луча',report:m=>'Точно в центр · '+m.stats[0].lensCores,earned:m=>m.stats[0].lensCores>0}
];
// Each escort starts with a specific signal. Only the subsequent light
// hits advance the convoy. A new round resets both parts together.
const convoyLevels=[
  {id:'flare',title:'Сигнал с берега',player:'finn',enemy:'tar',stage:'lighthouse',startGap:840,
    trigger:'lenses',required:1,call:'Попади лучом',goal:'Луч → 1 быстрый удар',
    hint:'Жми молнию один раз. После луча зажми удар.'},
  {id:'broadside',title:'Залп с борта',player:'kess',enemy:'shen',stage:'lantern',startGap:690,
    trigger:'bounces',required:2,call:'Ядро с отскоком',goal:'Отскок → 2 удара',
    hint:'Жми молнию издали. Затем зажми быстрый удар.'},
  {id:'channel',title:'Вход в гавань',player:'finn',enemy:'atlas',stage:'lighthouse',startGap:360,
    trigger:'lensCores',required:3,call:'Попади в центр',goal:'Центр луча → 3 удара',
    hint:'Жми молнию, повтори на ×2 и зажми удар.'}
].map(t=>({...t,openingCast:true,
  earned:m=>m.stats[0].escorts>=t.required,
  report:m=>m.stats[0][t.trigger]?'Быстрые удары · '+m.stats[0].escorts+' / '+t.required:t.call}));
const trialRoutes=[
  {id:'storm',title:'Путь бури',short:'Буря',stages:stormLevels},
  {id:'tide',title:'Солнечный прилив',short:'Прилив',stages:tideLevels},
  {id:'masks',title:'Бал масок',short:'Маски',stages:maskLevels},
  {id:'sky',title:'Осколки неба',short:'Небо',stages:skyLevels},
  {id:'ember',title:'Пепел и цветы',short:'Пепел',stages:emberLevels},
  {id:'sands',title:'Пески времени',short:'Пески',stages:sandsLevels},
  {id:'north',title:'Зов севера',short:'Север',stages:northLevels},
  {id:'neon',title:'Неоновый ливень',short:'Неон',stages:neonLevels},
  {id:'circus',title:'Лунный цирк',short:'Цирк',stages:circusLevels},
  {id:'steam',title:'Стальной экспресс',short:'Рельсы',stages:steamLevels},
  {id:'fox',title:'Лисьи огни',short:'Лисы',stages:foxLevels},
  {id:'fleet',title:'Небесный флот',short:'Флот',stages:fleetLevels},
  {id:'hunt',title:'Дикая охота',short:'Охота',stages:huntLevels},
  {id:'depths',title:'Тайны глубин',short:'Бездна',stages:depthsLevels},
  {id:'orbit',title:'Звёздный рубеж',short:'Орбита',stages:orbitLevels},
  {id:'dragon',title:'Сердце дракона',short:'Дракон',stages:dragonLevels},
  {id:'west',title:'Дикий Запад',short:'Запад',stages:westLevels},
  {id:'olympus',title:'Гроза Олимпа',short:'Олимп',stages:olympusLevels},
  {id:'nile',title:'Тайны Нила',short:'Нил',stages:nileLevels},
  {id:'street',title:'Ритм улиц',short:'Улицы',stages:streetLevels},
  {id:'nocturne',title:'Полуночный замок',short:'Замок',stages:nocturneLevels},
  {id:'toybox',title:'Мастерская чудес',short:'Цех',stages:toyboxLevels},
  {id:'kitchen',title:'Битва поваров',short:'Вок',stages:kitchenLevels},
  {id:'prism',title:'Сердце кристалла',short:'Кристалл',stages:prismLevels},
  {id:'bloom',title:'Сад великанов',short:'Сад',stages:bloomLevels},
  {id:'signal',title:'Последний маяк',short:'Маяк',stages:signalLevels},
  {id:'convoy',title:'Ночной конвой',short:'Конвой',stages:convoyLevels}
];
const lessons = [
  {goal:'walk', keys:['left','right'], text:'Подойди к сопернику'},
  {goal:'light', keys:['light'], text:'Попади быстрым ударом'},
  {goal:'combo', keys:['light','light','light'], text:'Удерживай удар до конца серии'},
  {goal:'break', keys:['heavy'], text:'Пробей защиту тяжёлым ударом'},
  {goal:'dash', keys:['dash'], text:'Сделай рывок'},
  {goal:'air', keys:['jump','light'], text:'Подпрыгни и ударь в воздухе'},
  {goal:'guard', keys:['block'], text:'Удерживай блок против удара'},
  {goal:'parry', keys:['block'], text:'Блок на золотой вспышке'},
  {goal:'power', keys:['special'], text:'Попади спецприёмом'}
];
const levels = ['Новичок','Боец','Мастер'];
const modes = { story:'Кампания', duel:'Дуэль с ИИ', versus:'Два игрока', training:'Тренировка', survival:'Выживание' };
const actions = ['left','right','jump','block','light','heavy','dash','special'];
const mappings = [
  ['KeyA','KeyD','KeyW','KeyS','KeyF','KeyG','KeyR','KeyH'],
  ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyJ','KeyK','KeyI','KeyL']
];
const labels = [
  ['A','D','W','S','F','G','R','H'],
  ['←','→','↑','↓','J','K','I','L']
];
const chapters = [
  { id:'ashes', cover:'s1', focus:26,
    title:'Голос из пепла', enemy:'tai', stage:'roofs', lines:[
    [8,'Орбита Ориса • Год 310','Когда загорелся флагман, пилот Мира успела отправить сестре одно сообщение. Рэйна так и не решилась его открыть.'],
    [0,'Семь лет спустя','Орбитальное кольцо заслонило солнце. Все передатчики Ориса разом поймали сигнал с погибшего флагмана.'],
    [0,'Мира','Рэйна? Если слышишь меня, не дай им зажечь солнце. Я ещё здесь.'],
    [1,'Рэйна','Это голос моей сестры. Тай, твой передатчик поймал сигнал первым. Дай мне координаты.'],
    [1,'Тай','Я обещал Мире, что ты за ней не пойдёшь. Прости, подруга. Придётся выбить из меня этот чип.']
  ]},
  { id:'black-box', cover:'s2', focus:32,
    title:'Чёрный ящик', enemy:'vespa', stage:'fleet', lines:[
    [1,'Тай','Забирай чип. Только послушай, что идёт после её слов. Там ещё три тысячи голосов. И каждый просит об одном и том же.'],
    [9,'Кладбище флота','Чип подходит к разъёму в обгоревшем бортовом самописце. На карте вспыхивает точка в горах. За спиной щёлкает предохранитель клинка.'],
    [2,'Веспа','Вытащить живых из огня было нельзя. Адмирал скопировал их разум в кольцо. Теперь оно пьёт свет целой звезды.'],
    [2,'Рэйна','И тебе заплатили, чтобы стереть их?'],
    [2,'Веспа','Мой сын каждую ночь спрашивает, когда вернётся утро. Отойди от пульта.']
  ]},
  { id:'memory', cover:'s3', focus:32,
    title:'Право на память', enemy:'ion', stage:'archive', lines:[
    [2,'Веспа','Ладно. У тебя есть час до того, как замёрзнет океан. Ключ к кольцу хранит страж в горах.'],
    [3,'Ион-7','Обнаружено родство с пилотом Мирой. Для доступа назовите её последнее воспоминание.'],
    [3,'Рэйна','Мы поссорились перед вылетом. Я так и не ответила на её звонок.'],
    [3,'Ион-7','Ответ неверный. Включаю боевой протокол. Если победите, воспроизведу запись полностью.']
  ]},
  { id:'orders', cover:'s4', focus:24,
    title:'Цена приказа', enemy:'orren', stage:'dock', lines:[
    [10,'Мира • Запись','Мелкая, я знаю, что ты сердишься. Помнишь, как мы запускали бумажные фонари? Если я задержусь, запусти один за меня.'],
    [4,'Орбитальный док','Страж отдаёт пропуск на последний челнок. В доке у самого шлюза Рэйну ждёт человек, которого она помнит в форме адмирала.'],
    [4,'Оррен','Ты всегда была её мелкой. Даже когда стала выше на полголовы.'],
    [4,'Рэйна','Папа? Значит, это ты спрятал Миру на орбите. Почему ты молчал все эти годы?'],
    [4,'Оррен','Я ищу способ вернуть ей тело. Отключишь кольцо — потеряешь её навсегда. Я не дам тебе подняться на борт.']
  ]},
  { id:'shadow', cover:'s5', focus:27,
    title:'Последняя тень', enemy:'nox', stage:'core', lines:[
    [4,'Оррен','Держи ключ. У кольца есть второй источник энергии. Один живой разум может заменить звезду. Я предлагал свой, но хранитель меня отверг.'],
    [5,'Нокс','Я Нокс. Я сложен из тысяч последних желаний. Твой отец хотел вернуть лишь одну из нас.'],
    [5,'Рэйна','А я хочу услышать каждую. Сними маску. Дай им говорить.'],
    [5,'Нокс','Тогда разбей её. Я не могу ослушаться своего первого приказа — сохранить нас любой ценой.']
  ]}
];
const endingIntro = [11,'Мира','Ты всё-таки пришла. Нас можно отпустить, и небо снова станет светлым. Или ты можешь остаться здесь, питать кольцо своим сознанием. У города будет солнце, а у нас — время.'];
const endings = [
  [[6,'Рэйна','Видишь огни внизу? Я попросила Тая раздать людям бумажные фонари. Сегодня за каждого из вас взлетит один.'],
   [6,'Рассвет','Кольцо распалось на тысячи искр. На крыше Ориса Рэйна и отец встретили утро. Впервые за семь лет они смогли заговорить о Мире.']],
  [[7,'Рэйна','Скажи отцу, что я перезвоню. И в этот раз точно отвечу.'],
   [7,'Второе небо','Орис оттаял. С тех пор на закате в небе проступает город из света. Тай первым поймал новый сигнал. Две сестры спорили, кто из них выше.']]
];

// A detour, kept outside the ordered chapters so legacy saves keep their meaning.
const wharfChapter={
  title:'Третий гудок', after:'black-box', enemy:'saira', stage:'wharf', cover:'s12',
  lines:[
    [12,'Сайра','Видишь три огня на воде? Это лодки, которым ещё идти домой. Снимешь маяк — они потеряют берег.'],
    [12,'Рэйна','В твоём сигнале голос моей сестры. Дай мне послушать.'],
    [12,'Сайра','Тогда слушай внимательно. На третьем гудке здесь нельзя стоять.']
  ],
  log:'Рэйна записала сигнал и оставила маяк на причале. Все три лодки вернулись. В реестре пропавших кораблей я впервые за семь лет зачеркнула сразу три строки. А на записи после третьего гудка кто-то тихо позвал меня по имени.'
};
