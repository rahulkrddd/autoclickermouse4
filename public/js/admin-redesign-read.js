/* Admin Redesign GET requests: bounded waiting, retry and actionable errors. */
(()=>{'use strict';
 async function read(url,{timeout=12000,retries=1}={}){
  let last;
  for(let attempt=0;attempt<=retries;attempt++){
   const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeout);
   try{
    const response=await fetch(url,{method:'GET',credentials:'same-origin',cache:'no-store',signal:controller.signal,headers:{Accept:'application/json'}});
    if(!response.ok){const error=Error('HTTP '+response.status+' loading '+url);error.status=response.status;throw error;}
    const data=await response.json();return data;
   }catch(error){last=error;if(error.status&&error.status<500)break;}
   finally{clearTimeout(timer);}
  }
  throw Error((last?.name==='AbortError'?'Request timed out':'Request failed')+' for '+url+'. Check connection and tap Retry.');
 }
 window.AdminRedesignRead=read;
})();
