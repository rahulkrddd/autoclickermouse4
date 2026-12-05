window.StoreDateAdmin={
 settings(form,bar,country,saved){
 const panel=document.createElement('section');panel.className='settings-card';
 panel.innerHTML='<div class="settings-card-head"><span>Store date and time</span><small>Used for order, payment and reporting dates. Stored timestamps stay in UTC.</small></div><label>Store timezone<select id="set_storeTimezone" required></select></label><label>Date format<select id="set_storeDateFormat"><option value="locale">Country default</option><option>DD/MM/YYYY</option><option>MM/DD/YYYY</option><option>YYYY-MM-DD</option></select></label><label>Time format<select id="set_storeTimeFormat"><option value="locale">Country default</option><option>12-hour</option><option>24-hour</option></select></label><p aria-live="polite" class="muted"></p>';
 if(bar)bar.before(panel);else form.append(panel);const [zone,date,time]=panel.querySelectorAll('select'),note=panel.querySelector('p'),selection={};selection[country.value]=saved.storeTimezone;
 date.value=saved.storeDateFormat||'locale';time.value=saved.storeTimeFormat||'locale';
 const preview=()=>{note.textContent='Preview: '+StoreTime.format(new Date(),'timestamp',{country:country.value,zone:zone.value,dateFormat:date.value,timeFormat:time.value});};
 const render=()=>{const options=StoreTime.choices(country.value);zone.replaceChildren(...options.map((id,i)=>new Option(id+(i===0?' (preferred)':''),id)));zone.value=StoreTime.effective(country.value,selection[country.value]);preview();};
 country.addEventListener('change',render);zone.addEventListener('change',()=>{selection[country.value]=zone.value;preview();});date.addEventListener('change',preview);time.addEventListener('change',preview);render();
 },
 values(){return Object.fromEntries(['storeTimezone','storeDateFormat','storeTimeFormat'].map(k=>[k,document.getElementById('set_'+k)?.value]).filter(([,v])=>v!==undefined));}
};
