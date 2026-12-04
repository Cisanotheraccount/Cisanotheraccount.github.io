const floors = {
  62: 'Floor 6 · Elevator lobby',
  111: 'Elevator lobby · Likely floor 5',
  201: 'Floor 4 · Classroom corridor and 400-series room signs',
  303: 'Library level (300) · Avery Library entrance and curved stairs',
  330: 'Landing between the library and Wood Auditorium · Likely floor 2',
  375: 'Floor 1 · Straight stairway to the Wood Auditorium entrance',
  380: 'Floor 1 · Wood Auditorium, Room 113',
  450: 'Floor 1 · Red foyer outside Wood Auditorium',
  700: 'Floor 1 · Utility corridor to the Output Shop, Room 116'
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
function joinEvidence(edge) {
  const u = edge.uncertainty;
  if (typeof u === 'object' && u !== null) {
    const details = [];
    if (englishText(u.position)) details.push(u.position.charAt(0).toUpperCase() + u.position.slice(1) + '.');
    if (Array.isArray(u.scaleRatioWindowRange)) details.push('Scale ratio across fitting windows: ' + u.scaleRatioWindowRange.map(n => n.toFixed(2)).join('–') + '.');
    if (Number.isFinite(u.heldOutVerticalP90Meters)) details.push('90th-percentile vertical error on held-out measurements: ' + (100*u.heldOutVerticalP90Meters).toFixed(1) + ' cm.');
    if (Array.isArray(u.windowsVerticalRangeMeters)) details.push('Vertical displacement across fitting windows: ' + u.windowsVerticalRangeMeters.map(n => (n*100).toFixed(1)).join(' to ') + ' cm.');
    if (englishText(u.horizontalEstimate)) details.push('Horizontal displacement uses measured duration and inertial endpoint velocity. The image-depth translation estimate is less certain.');
    if (details.length) return details.join(' ');
  }
  if (englishText(u) && u) return u;
  const [start,end] = edge.seamEpochs || [];
  if (start === end) return 'Both sections use the same recorded camera center. Orientation and scale come from sensor measurements and local camera fits.';
  if (edge.registrationClass === 'closed-loop-depth-estimated') return 'The outbound and return views share architectural features. Across three held-out loop tests, the estimated position shifted by 0.20–0.41 of a local capture step. The physical error is unknown.';
  const difference = edge.independentTranslationDifferenceMeters;
  if (Number.isFinite(difference)) return 'The image-depth and inertial displacement estimates differ by ' + difference.toFixed(2) + ' m. The physical error is unknown.';
  return englishText(edge.method) && edge.method ? edge.method : 'This connection uses an estimated camera position. Its physical error is unknown.';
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
  panel.querySelector('small').textContent=report.coverage.represented+' of '+report.coverage.total+' capture positions · '+report.includedModels.length+' registered sections. The library entrance shows ghosting.';
  const warnings=[];
  if (report.woodSpatialCheck?.status==='needs-review') warnings.push('The distance from Wood Auditorium to the adjoining corridor is under review.');
  if (report.gravityAudit?.maximumSubstantialSectionDifferenceDegrees>12) warnings.push('Some rooms tilt across floors. Level alignment is under review.');
  if (warnings.length) {
    const warning=document.getElementById('geometry-review');warning.hidden=false;warning.textContent=warnings.join(' ');
  }
  document.dispatchEvent(new CustomEvent('avery-route-ready',{detail:{report,cameras}}));
  const check=report.floorElevation;
  if (check) {
    const box=document.createElement('details');box.id='floor-heights';
    addText(box,'summary',check.status==='passed'?'Floor elevation order verified':'Floor elevation order under review');
    for (const anchor of check.anchors) {
      const height=anchor.relativeToWood380RootUnits;
      const name=floorName(anchor.epoch,!anchor.confirmed)||(englishText(anchor.label)?anchor.label:'Floor landmark');
      addText(box,'p',name+' · Frame '+anchor.epoch+' · '+(Number.isFinite(height)?height.toFixed(2):'Under review'));
    }
    addText(box,'p','Heights use reconstruction units relative to Wood Auditorium at frame 380. Individual stair heights have not been surveyed.');
    select.before(box);
  }
  const joins=report.estimatedJoins||[];
  if (joins.length) {
    const box=document.getElementById('seam-note');box.hidden=false;
    box.querySelector('summary').textContent='Estimated connections ('+joins.length+')';
    const body=box.querySelector('div');
    addText(body,'p','Source frames start at 0. The stair connections use inertial and image-depth estimates. The locker corridor uses matching features from the return walk. Individual steps and connection errors have not been surveyed.');
    for (const edge of joins) addText(body,'p','Frames '+(edge.seamEpochs||[]).join(' → ')+' · '+joinEvidence(edge));
  }
  const groups=new Map();
  for (const jump of [...report.jumps].sort((a,b)=>a.epoch-b.epoch)) {
    if (!groups.has(jump.kind)) {
      const group=document.createElement('optgroup');group.label=groupTitles[jump.kind]||'Other route landmarks';select.append(group);groups.set(jump.kind,group);
    }
    groups.get(jump.kind).append(new Option(locationName(jump),jump.epoch+'|'+jump.direction));
  }
  if (report.jumps.some(j=>j.kind==='inferred')) {
    const hint=document.createElement('small');hint.textContent='Likely floor numbers follow the walking route and small plaques.';select.after(hint);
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
  document.querySelector('#building-controls small').textContent='Floor navigation is unavailable. Reload the viewer to try again.';
  console.error(error);
});
