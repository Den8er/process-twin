const $ = (id) => document.getElementById(id);
const copy = {
  intro:["Investigate faults in a simulated water station. Follow the instruments and alarms to the model’s diagnosis.","Расследуйте сбои на виртуальной насосной станции. Проследите путь от показаний приборов и тревог до диагноза модели."],
  reset:["Reset","Сброс"], loading:["Loading replays…","Загрузка сценариев…"], station:["Water station","Насосная станция"],
  tankA:["Supply tank","Питающий резервуар"], tankB:["Receiving tank","Приёмный резервуар"],
  returnFlow:["Return flow","Обратный расход"], command:["Valve command","Команда на клапан"], makeup:["Make-up flow","Расход подпитки"],
  investigation:["Alarm investigation","Расследование тревог"], simulation:["Simulated","Симуляция"],
  trend:["Level trends","Тренды уровня"], timeline:["Alarm timeline","Журнал тревог"],
  trendNote:["Dashed marker: known fault injection time in the simulator.","Пунктир отмечает заданный момент возникновения неисправности."],
  eventNote:["Select an event to jump to its timestamp.","Нажмите на событие, чтобы перейти к его времени."],
  evaluation:["Model evaluation and limits","Оценка модели и ограничения"],
  footer:["Denis Matskov · Python simulator · No connection to industrial equipment.","Denis Matskov · Симулятор на Python · Без связи с промышленным оборудованием."],
  data:["Replay data ↗","Данные сценариев ↗"], normal:["Normal operation","Штатный режим"], leak:["Leak","Утечка"],
  drift:["Level sensor drift","Дрейф уровнемера"], stiction:["Valve stiction","Заедание клапана"],
  play:["▶ Play","▶ Пуск"], pause:["Ⅱ Pause","Ⅱ Пауза"], portfolio:["Portfolio","Портфолио"],
  warmup:["Collecting samples…","Накопление измерений…"], unclear:["Review required","Нужна проверка"],
  scores:["Model scores","Оценки модели"], evidence:["Instrument evidence","Диагностические признаки"],
  balance_a:["LT-101 · supply balance residual","LT-101 · невязка баланса питающего резервуара"],
  balance_b:["LT-102 · receiving balance residual","LT-102 · невязка баланса приёмного резервуара"],
  valve_gap:["FV-102 · valve tracking error","FV-102 · ошибка позиционирования клапана"],
  level_a:["LT-101 · high level","LT-101 · высокий уровень"], level_b:["LT-102 · low level","LT-102 · низкий уровень"],
  persistent:["W-01 · persistent abnormal condition","W-01 · устойчивое отклонение"],
  makeup_high:["FT-103 · high make-up flow","FT-103 · повышенный расход подпитки"],
  first:["First alarm","Первая тревога"],
  reasons:{
    normal:["Current measurements fit normal operation.","Текущие измерения укладываются в нормальный режим."],
    leak:["Receiving tank loses more water than the measured flows explain.","Падение уровня в приёмном резервуаре превышает расчёт по измеренным расходам."],
    drift:["Supply level disagrees with the balance of measured flows.","Показания уровня в питающем резервуаре расходятся с балансом измеренных потоков."],
    stiction:["Measured valve position does not follow its command.","Фактическое положение клапана расходится с командой."]
  },
  alarms:["Active alarms","Активные тревоги"], raised:["Alarm","Тревога"], cleared:["Cleared","Снята"],
  empty:["No alarms at this time.","К выбранному моменту тревог нет."],
  votes:["Random forest scores are uncalibrated. The example shows the top cause at ≥75%.","Оценки Random Forest не калиброваны. Диагноз в демо показывается при оценке от 75%."],
  limits:["Models are trained and tested on disjoint synthetic runs. Metrics apply to this simulation. The transition window after injection is excluded from evaluation.","Модель обучена и проверена на разных синтетических прогонах. Метрики относятся к этому симулятору. Переходное окно после внесения неисправности исключено из оценки."],
  holdout:["Held-out runs","Отложенных прогонов"], truth:["True → Predicted","Истина → Прогноз"],
  error:["Could not load replay data. Open this demo via HTTP.","Не удалось загрузить сценарии. Откройте демо по HTTP."]
};
const scenarios = ["normal","leak","drift","stiction"];
let lang = "en", report, scenario = "normal", tick = 35, timer = null;
const tr = (key) => copy[key][lang === "ru" ? 1 : 0];
const num = (n, d=1) => n.toLocaleString(lang, {minimumFractionDigits:d, maximumFractionDigits:d});
const clock = (s) => `0${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
const caseData = () => report.cases[scenario];
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function labels(value) {
  lang = value === "ru" ? "ru" : "en";
  document.documentElement.lang = lang;
  $("en").setAttribute("aria-pressed", lang === "en");
  $("ru").setAttribute("aria-pressed", lang === "ru");
  $("portfolio").href = `https://den8er.github.io/Den8er/?lang=${lang}`;
  $("portfolio").textContent = tr("portfolio");
  $("scrub").setAttribute("aria-label",lang === "ru" ? "Время симуляции" : "Simulation time");
  $("trend").setAttribute("aria-label",tr("trend"));
  $("scenarios").setAttribute("aria-label",lang === "ru" ? "Сценарий" : "Scenario");
  document.querySelectorAll("[data-key]").forEach(node => node.textContent = tr(node.dataset.key));
  if (!report) return;
  $("scenarios").replaceChildren(...scenarios.map((id) => {
    const button = el("button",tr(id));
    button.dataset.scenario = id;
    return button;
  }));
  buildEvaluation();
  render();
}
function buildEvaluation() {
  const value = report.evaluation;
  const wrap = el("div",undefined,"matrix");
  const table = el("table");
  const heading = table.createTHead().insertRow();
  heading.append(...[tr("truth"), ...scenarios.map(tr)].map(x=>el("th",x)));
  const body=table.createTBody();
  value.matrix.forEach((line,i)=>{
    const row = body.insertRow();
    row.append(el("th",tr(scenarios[i])), ...line.map(x=>el("td",String(x))));
  });
  wrap.append(table);
  $("eval-data").replaceChildren(el("p",`Macro F1 ${num(value.macro_f1,3)} · ${tr("holdout")} ${value.test_runs}`),
     wrap,el("p",tr("limits"),"note"));
}
function render() {
  const data=caseData(), row=data.rows[tick];
  $("clock").textContent=clock(tick);
  $("scrub").value=tick;
  $("scrub").setAttribute("aria-valuetext",clock(tick));
  $("play").textContent=tr(timer ? "pause" : "play");
  $("scenarios").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x.dataset.scenario===scenario));
  $("water-a").style.height=`${Math.min(100,row.a)}%`;
  $("water-b").style.height=`${Math.min(100,row.b)}%`;
  for (const [key,value,unit] of [["level-a",row.a,"%"],["level-b",row.b,"%"],["pump",row.pump,"L/s"],
      ["return-flow",row.return,"L/s"],["valve-command",row.cmd,"%"],["valve",row.valve,"%"],["makeup",row.makeup,"L/s"]]){
    const label = lang === "ru" && unit==="L/s" ? "л/с" : unit;
    $(key).textContent=`${num(value,unit==="%" ? 1 : 2)} ${label}`;
  }
  const visible=data.events.filter(event=>event.t<=tick);
  const current=new Set();
  visible.forEach(event=>event.active ? current.add(event.tag) : current.delete(event.tag));
  $("status").textContent=current.size ? `${tr("alarms")} · ${current.size}` : tr("normal");
  $("status").classList.toggle("warn",current.size>0);
  if (!row.scores){
    $("verdict").textContent=tr("warmup");
    $("verdict").classList.remove("warn");
    $("scores").replaceChildren(); $("evidence").replaceChildren();
  } else {
    const ranked=Object.entries(row.scores).sort((a,b)=>b[1]-a[1]);
    const [top, score]=ranked[0];
    $("verdict").textContent=score >= .75 ? tr(top) : tr("unclear");
    $("verdict").classList.toggle("warn",top!=="normal" || score<.75);
    if (score >= .75) $("verdict").append(el("small",copy.reasons[top][lang==="ru" ? 1 : 0]));
    $("scores").replaceChildren(el("b",tr("scores"),"note"),...ranked.map(([id,prob])=>{
      const item=el("div",undefined,"score"),bar=el("span",undefined,"bar"),fill=el("i");
      fill.style.width=`${prob*100}%`;
      bar.append(fill);
      item.append(el("span",tr(id)),el("b",`${num(prob*100,0)}%`),bar);
      return item;
    }));
    const list=el("ul");
    for (const [key,x] of Object.entries(row.evidence)){
      const unit=key==="valve_gap" ? "%" : lang==="ru" ? "л/с" : "L/s";
      list.append(el("li",`${tr(key)} · ${num(x,2)} ${unit}`));
    }
    $("evidence").replaceChildren(el("b",tr("evidence")),list,el("div",tr("votes"),"note"));
  }
  $("event-count").textContent=String(visible.length);
  const firstAlarm = visible.find(event=>event.active);
  $("first-alarm").textContent=firstAlarm ? `${tr("first")} · ${clock(firstAlarm.t)} · ${tr(firstAlarm.tag)}` : "";
  $("events").replaceChildren(...(visible.length ? [...visible].reverse().map(event=>{
    const li=el("li",undefined,event.active ? "" : "cleared"), button=el("button");
    button.dataset.time=event.t;
    button.append(el("time",clock(event.t)),el("span",`${tr(event.active ? "raised" : "cleared")} · ${tr(event.tag)}`));
    li.append(button);
    return li;
  }) : [el("li",tr("empty"),"note")]));
  chart(data.rows);
}
function chart(rows) {
  const c=$("trend"), rect=c.getBoundingClientRect(), scale=devicePixelRatio || 1;
  if (!rect.width) return;
  c.width=rect.width*scale; c.height=rect.height*scale;
  const ctx=c.getContext("2d");
  ctx.scale(scale,scale);
  const w=rect.width,h=rect.height,l=38,b=h-25,r=w-12,t=10;
  const max=Math.max(100,Math.ceil(Math.max(...rows.slice(0,tick+1).map(row=>Math.max(row.a,row.b)))/25)*25);
  const gx=(i)=>l+(r-l)*i/(rows.length-1), gy=(value)=>b-(b-t)*value/max;
  ctx.font="10px monospace";ctx.lineWidth=1;
  for(let value=0;value<=max;value+=25){
    const y=gy(value);
    ctx.strokeStyle="#2b3c46";ctx.beginPath();ctx.moveTo(l,y);ctx.lineTo(r,y);ctx.stroke();
    ctx.fillStyle="#9fb3bc";ctx.fillText(String(value)+"%",2,y+3);
  }
  for(let i=0;i<rows.length;i+=30){
    ctx.fillStyle="#9fb3bc";ctx.fillText(clock(i),gx(i)-10,h-5);
  }
  if(scenario!=="normal" && tick>=report.fault_at){
    const x=gx(report.fault_at);
    ctx.setLineDash([4,5]);ctx.strokeStyle="#ffc882";
    ctx.beginPath();ctx.moveTo(x,t);ctx.lineTo(x,b);ctx.stroke();ctx.setLineDash([]);
  }
  for (const [sensor,color] of [["a","#65e9c3"],["b","#9fcfff"]]){
    ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();
    for(let i=0;i<=tick;i++){
      const x=gx(i),y=gy(rows[i][sensor]);
      if(i===0) ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
}
function stop() { clearInterval(timer); timer=null; }
$("en").onclick=()=>labels("en"); $("ru").onclick=()=>labels("ru");
$("scenarios").onclick=(event)=>{
  const id=event.target.dataset.scenario;
  if(!scenarios.includes(id)) return;
  scenario=id;tick=35;stop();render();
};
$("play").onclick=()=>{
  if(timer){stop();render();return;}
  const end=caseData().rows.length-1;
  if(tick===end) tick=0;
  timer=setInterval(()=>{
    tick++;
    if(tick>=end) stop();
    render();
  },125);
  render();
};
$("reset").onclick=()=>{stop();tick=0;render();};
$("scrub").oninput=()=>{stop();tick=Number($("scrub").value);render();};
$("events").onclick=(event)=>{
  const button=event.target.closest("[data-time]");
  if(!button) return;
  stop();tick=Number(button.dataset.time);render();$("scrub").focus();
};
window.addEventListener("resize",()=>{if(report) chart(caseData().rows);});
labels(new URLSearchParams(location.search).get("lang"));
for(const id of ["play","reset","scrub"]) $(id).disabled=true;
fetch("replays.json").then((response)=>{
  if(!response.ok) throw Error("Replay unavailable");
  return response.json();
}).then((data)=>{
  report=data;$("load").hidden=true;$("dashboard").hidden=false;$("evaluation").hidden=false;
  for(const id of ["play","reset","scrub"]) $(id).disabled=false;
  labels(lang);
}).catch(()=>{
  $("load").dataset.key="error";
  $("load").textContent=tr("error");
});
