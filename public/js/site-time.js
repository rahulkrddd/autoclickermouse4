(function(root){
'use strict';
const zones=typeof module==='object'?require('./site-zones'):root.siteZones;
const choices=country=>zones[country]||['UTC'];
const preferred=country=>choices(country)[0];
function effective(country,zone){return choices(country).includes(zone)?zone:preferred(country);}
const config=()=>root.__STORE_TIME__||{country:'IN',zone:'Asia/Kolkata'};
function fmt(value,kind='timestamp',cfg=config()){
 if(value==null||value==='')return 'Not available';
 const d=new Date(value);if(!Number.isFinite(+d))return 'Not available';
 const locale=({IN:'en-IN',US:'en-US',GB:'en-GB',CA:'en-CA',AU:'en-AU'})[cfg.country]||'en-GB';
 const date={day:'numeric',month:'short',year:'numeric'},clock={hour:'numeric',minute:'2-digit',timeZoneName:'short',...(cfg.timeFormat==='12-hour'?{hour12:true}:cfg.timeFormat==='24-hour'?{hour12:false}:{})};
 const timeZone=effective(cfg.country,cfg.zone);
 if(kind==='date'&&cfg.dateFormat&&cfg.dateFormat!=='locale'){
 const v=parts(d,timeZone).slice(0,10),[y,m,day]=v.split('-');return cfg.dateFormat==='YYYY-MM-DD'?v:cfg.dateFormat==='MM/DD/YYYY'?`${m}/${day}/${y}`:`${day}/${m}/${y}`;
 }
 if(kind==='timestamp'&&cfg.dateFormat&&cfg.dateFormat!=='locale')return fmt(value,'date',cfg)+' '+fmt(value,'time',cfg);
 return new Intl.DateTimeFormat(locale,{timeZone,...(kind==='time'?clock:kind==='date'?date:{...date,...clock})}).format(d);
}
const partFormatters=new Map();
function parts(value,timeZone){if(value==null||value==='')return '';const d=new Date(value);if(!Number.isFinite(+d))return '';if(!partFormatters.has(timeZone))partFormatters.set(timeZone,new Intl.DateTimeFormat('en-GB',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));const p=Object.fromEntries(partFormatters.get(timeZone).formatToParts(d).map(p=>[p.type,p.value]));return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;}
function atLocal(value,zone=effective(config().country,config().zone)){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value||''))throw Error('Enter a valid local date and time');
 const target=Date.parse(value+'Z');if(!Number.isFinite(target))throw Error('Enter a valid local date and time');
 const offsets=new Set([-36,-12,0,12,36].map(h=>{const ms=target+h*3600000;return Date.parse(parts(ms,zone)+'Z')-ms;}));
 const matches=[...offsets].map(x=>target-x).filter(ms=>parts(ms,zone)===value);
 if(matches.length!==1)throw Error(matches.length?'This local time occurs twice. Choose a time outside the clock change.':'This local time does not exist. Choose another time.');
 return new Date(matches[0]);
}
function settings(cfg){const country=cfg.paymentCountry||cfg.sellerCountry||'IN';return {country,zone:effective(country,cfg.storeTimezone),dateFormat:cfg.storeDateFormat||'locale',timeFormat:cfg.storeTimeFormat||'locale'};}
const api={choices,preferred,effective,format:fmt,parts,atLocal,settings,local:value=>value?parts(value,effective(config().country,config().zone)):''};
if(typeof module==='object')module.exports=api;else root.StoreTime=api;
})(typeof window==='object'?window:globalThis);
