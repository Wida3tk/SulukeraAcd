// Some networks reset new connections to workers.dev; once a connection is open it stays good.
// Reads are simply repeated. Anything that writes is sent once only, after a harmless read has opened the connection.
// shortcut: hides the resets, does not stop them; move the worker to its own domain to remove the cause.
let steadyOpenAt=-Infinity;
async function steadyFetch(url,options={},repeat=/^(GET|HEAD)?$/i.test(options.method||'')){
  if(!repeat&&performance.now()-steadyOpenAt>60000)await steadyFetch(new URL('/health',url).href).catch(()=>{});
  for(let attempt=1;;attempt++){
    try{const response=await fetch(url,options);steadyOpenAt=performance.now();return response;}
    catch(error){steadyOpenAt=-Infinity;if(!repeat||attempt>=6||options.signal?.aborted)throw error;await new Promise(resolve=>setTimeout(resolve,250*attempt));}
  }
}
