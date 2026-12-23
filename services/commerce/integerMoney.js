'use strict';
const {EXPONENTS,currency}=require('../payment/currency/money');
function rational(value){const s=String(value??'0').trim();if(!/^\d+(\.\d{1,12})?$/.test(s))throw Error('Invalid decimal amount or rate');const [a,b='']=s.split('.');return{n:BigInt(a+b),d:10n**BigInt(b.length)}}
function safe(n){if(n<0n||n>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Monetary amount outside safe range');return Number(n)}
function round(n,d){if(d<=0n||n<0n)throw Error('Invalid rounding operands');return(n+d/2n)/d}
function minor(value,code='INR'){const r=rational(value);return safe(round(r.n*10n**BigInt(EXPONENTS[currency(code)]),r.d))}
function major(value,code='INR'){return Number(require('../payment/currency/money').decimal(value,code))}
function add(...values){return safe(values.reduce((n,v)=>{if(!Number.isSafeInteger(v)||v<0)throw Error('Expected minor-unit integer');return n+BigInt(v)},0n))}
function mul(value,quantity){if(!Number.isSafeInteger(value)||value<0||!Number.isSafeInteger(quantity)||quantity<0)throw Error('Invalid quantity or amount');return safe(BigInt(value)*BigInt(quantity))}
function percent(value,rate){const r=rational(rate);return safe(round(BigInt(value)*r.n,100n*r.d))}
function net(gross,rate){const r=rational(rate);return safe(round(BigInt(gross)*100n*r.d,100n*r.d+r.n))}
function allocate(total,weights){if(!Number.isSafeInteger(total)||total<0||weights.some(x=>!Number.isSafeInteger(x)||x<0))throw Error('Invalid allocation');const sum=weights.reduce((n,x)=>n+BigInt(x),0n);if(!sum){if(total)throw Error('Cannot allocate to zero weights');return weights.map(()=>0)}const rows=weights.map((x,i)=>({i,n:BigInt(total)*BigInt(x)/sum,r:BigInt(total)*BigInt(x)%sum}));let left=BigInt(total)-rows.reduce((n,x)=>n+x.n,0n);const sorted=[...rows].sort((a,b)=>a.r===b.r?a.i-b.i:a.r>b.r?-1:1);for(let i=0;left>0n;i++,left--)sorted[i%sorted.length].n++;return rows.map(x=>safe(x.n))}
function convert(value,from,to,rate){const r=rational(rate);if(r.n<=0n)throw Error('Invalid FX rate');return safe(round(BigInt(value)*r.n*10n**BigInt(EXPONENTS[currency(to)]),r.d*10n**BigInt(EXPONENTS[currency(from)])))}
module.exports={rational,safe,round,minor,major,add,mul,percent,net,allocate,convert};
