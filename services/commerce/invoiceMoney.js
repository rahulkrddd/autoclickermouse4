'use strict';
const symbols={USD:'$',GBP:'\u00a3',EUR:'\u20ac'};
function invoiceMoney(decimal,currency){const mark=symbols[currency];return mark?(String(decimal).startsWith('-')?'-'+mark+String(decimal).slice(1):mark+decimal):[currency,decimal].filter(Boolean).join(' ')}
module.exports=invoiceMoney;
