(function(root){
  const cache=new Map();
  const locales={INR:'en-IN',USD:'en-US',GBP:'en-GB',EUR:'de-DE',CAD:'en-CA',AUD:'en-AU',NZD:'en-NZ',SGD:'en-SG',HKD:'zh-HK',CHF:'de-CH',AED:'ar-AE-u-nu-latn',SEK:'sv-SE',NOK:'nb-NO',DKK:'da-DK',PLN:'pl-PL',CZK:'cs-CZ',JPY:'ja-JP'};
  const euro={IE:'en-IE',FR:'fr-FR',ES:'es-ES',DE:'de-DE'};
  root.shopMoney=function(amount,currency,country){
    if(amount==null||amount===''||!Number.isFinite(Number(amount)))return '';
    const code=String(currency||'').trim().toUpperCase();
    if(!/^[A-Z]{3}$/.test(code))return new Intl.NumberFormat('en').format(Number(amount));
    const locale=(code==='EUR'&&euro[country])||locales[code]||'en-US',key=locale+':'+code;
    if(!cache.has(key))cache.set(key,new Intl.NumberFormat(locale,{style:'currency',currency:code,currencyDisplay:'symbol'}));
    return cache.get(key).format(Number(amount));
  };
})(globalThis);
