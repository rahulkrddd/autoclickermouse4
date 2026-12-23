'use strict';
function normalizeMobile(value){return String(value||'').trim().replace(/[^\d+]/g,'').replace(/^00/,'+')}
function validPhone(value){return /^\+?[1-9]\d{6,14}$/.test(normalizeMobile(value))}
function validPostal(value,country){value=String(value||'').trim();return country==='IN'?/^\d{6}$/.test(value):country==='US'?/^\d{5}(-\d{4})?$/.test(value):country==='GB'?/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(value):/^[A-Z0-9 -]{2,12}$/i.test(value)}
function validCustomer(c,country){return c.name.length>=2&&c.name.length<=100&&!/[<>\x00-\x1f]/.test(c.name)&&c.address.length>=10&&c.address.length<=1000&&(country==='IN'?/^[6-9]\d{9}$/.test(c.mobile):validPhone(c.mobile))&&validPostal(c.pincode,country)&&(!c.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email))}
module.exports={normalizeMobile,validPhone,validPostal,validCustomer};
