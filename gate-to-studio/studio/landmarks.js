const floors = {
  62: 'Floor 6 · Elevator lobby',
  111: 'Elevator lobby · Likely floor 5',
  201: 'Floor 4 · Classroom corridor',
  303: 'Library level · Avery entrance',
  330: 'Likely floor 2 · Stair landing',
  375: 'Floor 1 · Auditorium stairs',
  380: 'Floor 1 · Wood Auditorium, Room 113',
  450: 'Floor 1 · Red foyer',
  700: 'Floor 1 · Output Shop corridor, 116'
};
const rooms = {
  '开放工作室、玻璃隔断走廊与主楼梯': 'Open studios, glass-partitioned hallway and main stairs',
  '主楼梯到 4 层教室走廊与 GSAPP 数字屏': 'Main stairs to the fourth-floor classrooms and GSAPP display',
  '弧形楼梯平台与带拱窗的桌椅区': 'Curved stair landing and seating beside arched windows',
  'Avery Library 入口及弧形楼梯': 'Avery Library entrance and curved stairs',
  '窄门厅与数字屏': 'Small vestibule with a digital display',
  '窄直梯到 Wood Auditorium 入口': 'Straight stairway to the Wood Auditorium entrance',
  'Wood Auditorium 外红色前厅': 'Red foyer outside Wood Auditorium',
  '浅色壁面的排椅小厅': 'Light-walled room with rows of seats',
  '公共桌椅区、餐饮柜台与楼梯': 'Common seating area, food counter and stairs',
  '开放楼梯、绿墙通道与玻璃门': 'Open staircase, green-walled passage and glass doors',
  'Wood Auditorium 大礼堂': 'Wood Auditorium',
  '桌椅公共区与卷帘门通道': 'Common seating area and passage with roller shutters',
  '设备管道走廊至 Output Shop': 'Utility corridor to the Output Shop',
  '浅色长廊与储物柜': 'Long, light-walled corridor with lockers',
  '开场工作室及离开工作室的走廊（试算）': 'Starting studio and adjoining corridor'
};
const englishText = value => typeof value === 'string' && !/\p{Script=Han}/u.test(value);
const groupTitles = {floor:'Confirmed floor landmarks', inferred:'Inferred floors', section:'Route sections'};
function floorName(epoch, inferred) {
  return epoch === 62 && inferred ? 'Upper elevator lobby · Likely floor 6' : floors[epoch];
}
function locationName(jump) {
  if (jump.kind === 'floor' || jump.kind === 'inferred') {
    return floorName(jump.epoch, jump.kind === 'inferred') ||
      (englishText(jump.label) ? jump.label : 'Landmark at capture ' + (jump.epoch + 1));
  }
  const raw = String(jump.label || '').replace(/\s*·\s*\d+$/, '').trim();
  const name = rooms[raw] || (englishText(raw) && raw && !/^repair[-_]/.test(raw) ? raw : 'Route section');
  return name + ' · Capture ' + (jump.epoch + 1);
}
function addText(parent,tag,value) {
  const element=document.createElement(tag);
  element.textContent=value;
  parent.append(element);
  return element;
}
async function loadRecord(name) {
  const response=await fetch(name);
  if (!response.ok) throw Error('Could not load ' + name);
  return response.json();
}
async function showLandmarks() {
  const panel=document.getElementById('building-controls');
  const select=panel.querySelector('select');
  const [report,cameras]=await Promise.all([loadRecord('build.json'),loadRecord('cameras.json')]);
  panel.querySelector('small').textContent=report.coverage.represented+'/'+report.coverage.total+' frames · '+report.includedModels.length+' sections. Ghosting at library entrance.';
  const warnings=[];
  if (report.woodSpatialCheck?.status==='needs-review') warnings.push('Auditorium–corridor distance uncertain.');
  if (report.gravityAudit?.maximumSubstantialSectionDifferenceDegrees>12) warnings.push('Some rooms tilt.');
  if (warnings.length) {
    const warning=document.getElementById('geometry-review');warning.hidden=false;warning.textContent=warnings.join(' ');
  }
  document.dispatchEvent(new CustomEvent('avery-route-ready',{detail:{report,cameras}}));
  const check=report.floorElevation;
  if (check) {
    const box=document.createElement('details');box.id='floor-heights';
    addText(box,'summary',check.status==='passed'?'Floor order verified':'Floor order under review');
    for (const anchor of check.anchors) {
      const height=anchor.relativeToWood380RootUnits;
      const name=floorName(anchor.epoch,!anchor.confirmed)||(englishText(anchor.label)?anchor.label:'Floor landmark');
      addText(box,'p',name+' · Frame '+anchor.epoch+' · '+(Number.isFinite(height)?height.toFixed(2):'Under review'));
    }
    addText(box,'p','Model heights relative to Wood Auditorium. Stair heights unsurveyed.');
    select.before(box);
  }
  const joins=report.estimatedJoins||[];
  if (joins.length) {
    const box=document.getElementById('seam-note');box.hidden=false;
    box.querySelector('summary').textContent='Estimated connections ('+joins.length+')';
    const body=box.querySelector('div');
    addText(body,'p','Stairs use motion and depth estimates. Matching landmarks connect the locker corridor. See registration data for errors.');
  }
  const groups=new Map();
  for (const jump of [...report.jumps].sort((a,b)=>a.epoch-b.epoch)) {
    if (!groups.has(jump.kind)) {
      const group=document.createElement('optgroup');group.label=groupTitles[jump.kind]||'Other route landmarks';select.append(group);groups.set(jump.kind,group);
    }
    groups.get(jump.kind).append(new Option(locationName(jump),jump.epoch+'|'+jump.direction));
  }
  if (report.jumps.some(j=>j.kind==='inferred')) {
    const hint=document.createElement('small');hint.textContent='Likely floors follow plaques and route order.';select.after(hint);
  }
  select.addEventListener('change',()=>{
    if (!select.value||!window.scanDiagnostic?.().ready) return;
    const [raw,direction]=select.value.split('|');
    const index=cameras.frames.findIndex(frame=>frame.index===Number(raw));
    if (index<0) return;
    const slider=document.getElementById('path');slider.value=index;slider.dispatchEvent(new Event('input',{bubbles:true}));
    const face=document.getElementById('direction');face.value=direction;face.dispatchEvent(new Event('change',{bubbles:true}));document.getElementById('scene').focus();
  });
  const ready=()=>{if (window.scanDiagnostic?.().ready) {select.disabled=false;clearInterval(timer);}};
  const timer=setInterval(ready,300);ready();
}
showLandmarks().catch(error=>{
  document.querySelector('#building-controls small').textContent='Floor menu unavailable. Reload to retry.';
  console.error(error);
});
