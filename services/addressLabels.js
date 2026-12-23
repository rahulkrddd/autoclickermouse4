'use strict';
const META={
 IN:{postalLabel:'PIN Code',postalExample:'110001',regionLabel:'State / Union Territory',cityLabel:'City',postalRequired:true},
 US:{postalLabel:'ZIP Code',postalExample:'10001',regionLabel:'State',cityLabel:'City',postalRequired:true},
 GB:{postalLabel:'Postcode',postalExample:'SW1A 1AA',regionLabel:'County / Region',cityLabel:'City / Town',postalRequired:true},
 CA:{postalLabel:'Postal Code',postalExample:'K1A 0B1',regionLabel:'Province / Territory',cityLabel:'City',postalRequired:true},
 AU:{postalLabel:'Postcode',postalExample:'2000',regionLabel:'State / Territory',cityLabel:'City / Suburb',postalRequired:true},
 DE:{postalLabel:'PLZ (Postleitzahl)',postalExample:'10115',regionLabel:'State',cityLabel:'City',postalRequired:true},
 FR:{postalLabel:'Code Postal',postalExample:'75001',regionLabel:'Region',cityLabel:'City',postalRequired:true},
 JP:{postalLabel:'Postal Code',postalExample:'100-0001',regionLabel:'Prefecture',cityLabel:'City / Ward',postalRequired:true},
 CN:{postalLabel:'Postal Code',postalExample:'100000',regionLabel:'Province / Municipality',cityLabel:'City',postalRequired:true},
 AE:{postalLabel:'P.O. Box',postalExample:'12345',regionLabel:'Emirate',cityLabel:'City',postalRequired:false,lookupSupported:false},
 SA:{postalLabel:'National Address / Postal Code',postalExample:'11564',regionLabel:'Province / Region',cityLabel:'City',postalRequired:true},
 BR:{postalLabel:'CEP',postalExample:'01001-000',regionLabel:'State',cityLabel:'City',postalRequired:true},
 RU:{postalLabel:'Postal Code',postalExample:'101000',regionLabel:'Federal Subject / Region',cityLabel:'City',postalRequired:true},
 IT:{postalLabel:'Postal Code',postalExample:'00100',regionLabel:'Province',cityLabel:'City',postalRequired:true},ES:{postalLabel:'Postal Code',postalExample:'28001',regionLabel:'Province',cityLabel:'City',postalRequired:true},NL:{postalLabel:'Postal Code',postalExample:'1012 AB',regionLabel:'Province',cityLabel:'City',postalRequired:true},PL:{postalLabel:'Postal Code',postalExample:'00-001',regionLabel:'Voivodeship',cityLabel:'City',postalRequired:true},BE:{postalLabel:'Postal Code',postalExample:'1000',regionLabel:'Region',cityLabel:'City',postalRequired:true},AT:{postalLabel:'Postal Code',postalExample:'1010',regionLabel:'State',cityLabel:'City',postalRequired:true},CH:{postalLabel:'Postal Code',postalExample:'8001',regionLabel:'Canton',cityLabel:'City',postalRequired:true},DK:{postalLabel:'Postal Code',postalExample:'1000',regionLabel:'Region',cityLabel:'City',postalRequired:true},NZ:{postalLabel:'Postcode',postalExample:'1010',regionLabel:'Region',cityLabel:'City',postalRequired:true}
};
function code(v){const x=String(v||'').trim().toUpperCase();const names={INDIA:'IN','UNITED STATES':'US','USA':'US','UNITED KINGDOM':'GB','UK':'GB','CANADA':'CA','AUSTRALIA':'AU','GERMANY':'DE','FRANCE':'FR','JAPAN':'JP','CHINA':'CN','UNITED ARAB EMIRATES':'AE','UAE':'AE','SAUDI ARABIA':'SA','BRAZIL':'BR','RUSSIA':'RU'};return names[x]||x||'IN'}
function get(country){return {postalLabel:'Postal Code',postalExample:'',regionLabel:'State / Province / Region',cityLabel:'City',postalRequired:true,lookupSupported:true,...META[code(country)]}}
function snapshot(country){const c=code(country),m=get(c);return {countryCode:c,postalLabel:m.postalLabel,regionLabel:m.regionLabel,cityLabel:m.cityLabel}}
module.exports={META,code,get,snapshot};
