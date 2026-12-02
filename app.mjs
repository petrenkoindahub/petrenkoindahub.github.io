import {createDecoder,ATTEMPT_LIMIT} from './decoder-engine.mjs';
import {createHistoryPanel} from './history-panel.mjs';
import {preloadDecoderSprites} from './decoder-assets.mjs';
const assetURL=path=>globalThis.LAB_ASSETS?.[path]||path;
const decoderSprites=preloadDecoderSprites(assetURL);
const $=s=>document.querySelector(s);
const powerSprites=decoderSprites.mountPower($('#power img'));
const lampSprites=Object.fromEntries(['amount','places'].map(key=>[key,decoderSprites.mountLamps($(`#lamps-${key}`))]));
const engine=createDecoder();
let connected=false,soundEnabled=true,opening=false;
let doorEpoch=0,doorTimers=[];
function cancelDoorTransition(){doorEpoch++;doorTimers.forEach(clearTimeout);doorTimers=[];}
function afterDoorDelay(callback,delay){const epoch=doorEpoch;doorTimers.push(setTimeout(()=>{if(epoch===doorEpoch)callback();},delay));}
const soundFiles={click:'klik_pda',reject:'pass_no',accept:'pass_ok',power:'decoder_on',alarm:'decoder_lock',door:'door_servomotor',doorStart:'door_start',doorStop:'door_stop'};
const sounds=Object.fromEntries(Object.entries(soundFiles).map(([key,file])=>{const a=new Audio(assetURL(`assets/audio/${file}.ogg`));a.preload='auto';a.volume=key==='alarm'?.3:.55;return[key,a];}));
function play(name){if(!soundEnabled||!sounds[name])return;const audio=sounds[name];audio.currentTime=0;audio.play().catch(()=>{});}
$('#sound').addEventListener('click',()=>{soundEnabled=!soundEnabled;$('#sound').textContent=`Звук: ${soundEnabled?'вкл.':'выкл.'}`;$('#sound').setAttribute('aria-pressed',soundEnabled);if(!soundEnabled)Object.values(sounds).forEach(a=>a.pause());else play('click');});
const specs=[['7',28,96,65,40],['8',105,96,65,40],['9',182,96,65,40],['4',28,146,65,40],['5',105,146,65,40],['6',182,146,65,40],['1',25,196,65,40],['2',105,196,65,40],['3',182,196,65,40],['0',28,246,65,40],['del',105,246,65,40],['bs',182,246,65,40],['enter',28,305,105,40],['esc',144,305,105,40]];
const keyActions={del:'clear',bs:'backspace',enter:'enter',esc:'escape'};
const keyNames={del:'C — очистить ввод',bs:'Стереть последнюю цифру',enter:'Передать код замку',esc:'Отсоединить прибор — закрыть дешифратор'};
for(const [key,x,y,w,h] of specs){const button=document.createElement('button');button.className='hardware-button';button.dataset.action=keyActions[key]||'digit';if(!keyActions[key])button.dataset.value=key;button.style.cssText=`left:${x}px;top:${y}px;width:${w}px;height:${h}px`;button.setAttribute('aria-label',keyNames[key]||`Цифра ${key}`);button.innerHTML=`<img class="pressed-sprite" src="${assetURL(`assets/decoder/ui_dec_btn_${key}_t.png`)}" alt="">`;$('#keypad-buttons').append(button);}
// Double-clicking Enter must not submit an empty code after its first submission.
// Other controls accept each deliberate click, especially quick OFF→ON resets.
document.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',e=>{if(b.dataset.action==='enter'&&e.detail>1)return;act(b.dataset.action,b.dataset.value,b);}));
const historyRows=Array.from({length:ATTEMPT_LIMIT},(_,i)=>{const e=document.createElement('button');e.type='button';e.className='history-row';e.addEventListener('click',()=>act('select',i));$('#history').append(e);return e;});
const historyPanel=createHistoryPanel(index=>act('select',index),decoderSprites);
function resize(){if(!connected)return;const rig=$('#rig');const scale=$('#hardware-stage').clientWidth/rig.offsetWidth;rig.style.setProperty('--scale',scale);}
new ResizeObserver(resize).observe($('#hardware-stage'));
const reasons={'duplicate-digit':'Цифры в варианте не должны повторяться.','incomplete-code':'На проверку отправлен неполный код.','repeated-guess':'Этот вариант уже проверялся.','attempt-limit':'Восемь пробных проверок исчерпаны.'};
function render(result={}){const s=engine.state();document.body.classList.toggle('alarm-active',s.alarm);$('#power').setAttribute('aria-pressed',s.power);$('#power').setAttribute('aria-label',s.power?'Выключить дешифратор — сбросить подбор и перейти к отправке кода':'Включить дешифратор — анализировать варианты');powerSprites.show(s.power?1:0);$('#black-screen').hidden=s.power;$('#history').hidden=!s.power;$('#input-display').classList.toggle('alarm',s.alarm);$('#input-display').textContent=s.alarm?'ПОПЫТКА ВЗЛОМА!':s.input;$('#input-display').style.fontSize=!s.alarm&&s.input.length>12?'16px':'';historyRows.forEach((row,i)=>{const entry=s.history[i];row.textContent=entry?.code||'';row.disabled=!entry||!s.power||opening||s.closed;row.classList.toggle('selected',s.selected===i);row.setAttribute('aria-pressed',s.selected===i);row.setAttribute('aria-label',entry?`Показать проверку ${i+1}: ${entry.code}`:`Проверка ${i+1} пока пуста`);});
  for(const key of ['amount','places'])lampSprites[key].show(s.lamps[key],`${key==='amount'?'Совпавших цифр':'Цифр на своих местах'}: ${s.lamps[key]}`);
  const enter=$('[data-action="enter"]');
  const enterAction=s.power?'Проверить вариант в дешифраторе':'Передать код замку — финальная проверка';
  enter.setAttribute('aria-label',enterAction);enter.title=`Зелёная ↵: ${enterAction.toLowerCase()}`;
  $('#power').title=s.power?'Выключить и сбросить подбор; код замка сохранится':'Включить анализатор для подбора кода';
  $('#input-display').setAttribute('aria-label',s.power?'Вариант для анализа':'Код для отправки замку');
  $('#attempts').innerHTML=`Проверки <strong>${s.attempts} / ${s.limit}</strong>`;
  $('#mode-label').textContent=s.power?'ВКЛ. · анализ вариантов':'ОТКЛ. · ввод в замок';
  $('#retry').hidden=opening||s.success||!(s.alarm||s.closed);
  let message='Для подбора включите тумблер. Если код уже известен, введите его и нажмите зелёную ↵ — он уйдёт прямо в замок.';
  if(s.power)message=s.attempts?'Нажмите на проверенную комбинацию на экране, чтобы вернуть её показания. Стрелки ↑ ↓ тоже работают.':'Наберите четыре разные цифры и нажмите зелёную ↵. Левый столбец — совпавшие цифры, правый — их места.';
  if(s.power&&s.remaining===0)message='Все восемь проверок использованы. Нажимайте на комбинации и сравнивайте лампы. Для окончательного ввода выключите тумблер, наберите код и нажмите зелёную ↵.';
  const found=s.history.find(h=>h.places===4);
  if(found)message=`Найден код ${found.code}. Запомните его: выключите тумблер, введите этот код заново и нажмите зелёную ↵.`;
  else if(!s.power&&s.attempts)message='Анализатор выключен. Введите код и нажмите зелёную ↵ для проверки замком. Чтобы продолжить подбор, включите тумблер.';
  if(result.type==='power'&&!s.power)message='Подбор сброшен, код замка прежний. Введите найденный код и нажмите зелёную ↵ или включите тумблер для нового подбора.';
  if(result.type==='input-limit')message='В коде только четыре цифры. Чтобы исправить ввод, нажмите ← или C.';
  if(result.type==='input-rejected')message='Эта цифра уже есть в набранном варианте. Выберите другую или исправьте ввод кнопками ← и C. Проверка не потрачена.';
  if(s.alarm)message=`${reasons[s.alarmReason]||'Обнаружена попытка взлома.'} ${s.power?'Выключите тумблер для сброса подбора.':'Для сброса включите и снова выключите тумблер.'} Код замка сохранится.`;
  if(s.status==='denied')message='Замок не принял код. Подключите дешифратор заново.';
  if(s.success)message='Код принят. Замок разблокирован.';
  $('#instruction').textContent=message;
  const selected=s.history[s.selected];
  $('#feedback-live').hidden=!selected;
  $('#feedback-live').textContent=selected?`Лампы для ${selected.code}: цифр ${s.lamps.amount} из 4 · на своих местах ${s.lamps.places} из 4.`:'';
  $('#door-status').textContent=s.success?'Доступ открыт':s.alarm?'Попытка взлома':s.status==='denied'?'Код отклонён':'Дверь заблокирована';
  document.querySelectorAll('[data-action]').forEach(b=>b.disabled=opening||s.closed);
  historyPanel.render(s);
}
function act(action,value,button){if(!connected||opening)return;const result=engine.dispatch(action,value);play(result.sound);if(button){button.classList.add('pressed');setTimeout(()=>button.classList.remove('pressed'),110);}render(result);if(result.type==='success')openDoor();else if(result.closed)disconnect(result.type==='denied'?'Код отклонён':'Дверь заблокирована');}
function connect(){if(opening)return;cancelDoorTransition();engine.dispatch('reset');connected=true;opening=false;$('#device-workspace').inert=false;$('#help-open').disabled=false;document.body.classList.add('connected');document.body.classList.remove('alarm-active','door-open','inside');$('#lobby').hidden=true;$('.entrance-scene').hidden=false;$('#device-workspace').hidden=false;$('#connection').hidden=true;render();resize();play('power');$('#power').focus({preventScroll:true});}
function disconnect(status='Дверь заблокирована'){historyPanel.close();connected=false;$('#device-workspace').hidden=true;document.body.classList.remove('connected','alarm-active');$('#connection').hidden=false;$('#door-status').textContent=status;$('#connect').focus({preventScroll:true});}
function openDoor(){if(opening)return;historyPanel.close();cancelDoorTransition();opening=true;$('#retry').hidden=true;$('#device-workspace').inert=true;$('#help-open').disabled=true;document.querySelectorAll('[data-action]').forEach(b=>b.disabled=true);document.body.classList.add('door-open');play('doorStart');afterDoorDelay(()=>play('door'),220);afterDoorDelay(()=>{play('doorStop');connected=false;opening=false;$('#device-workspace').hidden=true;$('.entrance-scene').hidden=true;$('#lobby').hidden=false;$('#help-open').disabled=false;document.body.classList.remove('connected');document.body.classList.add('inside');$('#lobby').focus({preventScroll:true});scrollTo({top:0,behavior:'instant'});},matchMedia('(prefers-reduced-motion:reduce)').matches?300:2100);}
$('#connect').addEventListener('click',connect);$('#retry').addEventListener('click',connect);$('#replay').addEventListener('click',()=>{cancelDoorTransition();opening=false;engine.dispatch('reset');$('#lobby').hidden=true;$('.entrance-scene').hidden=false;document.body.classList.remove('inside','door-open');disconnect();});
const manual=$('#manual-dialog');let manualOpener;
function openManual(e){manualOpener=e.currentTarget;manual.showModal();}
$('#help-open').addEventListener('click',openManual);manual.addEventListener('close',()=>manualOpener?.focus());manual.addEventListener('click',e=>{if(e.target===manual){const r=manual.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)manual.close();}});
document.addEventListener('keydown',e=>{
  if(!connected||opening||manual.open||e.ctrlKey||e.altKey||e.metaKey)return;
  const historyFocused=e.target.closest('.history-row');
  const hardwareFocused=e.target.closest('.hardware-button');
  if(e.target.closest('button:not(.hardware-button):not(.history-row),a,dialog'))return;
  const decoderKey=/^\d$/.test(e.key)||['Enter',' ','Backspace','Delete','ArrowUp','ArrowDown','Escape'].includes(e.key);
  // Guard before native-button activation too: held Enter on power or the
  // green button must not repeatedly toggle/reset or submit the cleared input.
  if(e.repeat&&decoderKey){e.preventDefault();return;}
  if(historyFocused&&(e.key==='Enter'||e.key===' '))return;
  if(e.key==='Enter'&&hardwareFocused&&hardwareFocused.dataset.action!=='digit')return;
  let action,value;
  if(/^\d$/.test(e.key)){action='digit';value=e.key;}
  else action={Enter:'enter',Backspace:'backspace',Delete:'clear',ArrowUp:'up',ArrowDown:'down',Escape:'escape'}[e.key];
  if(action){
    e.preventDefault();
    const button=document.querySelector(`[data-action="${action}"]${value!==undefined?`[data-value="${value}"]`:''}`);
    act(action,value,button);
    if(historyFocused&&(action==='up'||action==='down'))historyRows[engine.state().selected]?.focus();
    else if(action==='digit')button?.focus();
  }
});
