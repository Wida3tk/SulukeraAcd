// Some networks reset new connections to workers.dev, so a request that never got an answer is sent again.
// Only for requests that are safe to repeat: reads, the password link (throttled on the server) and the activation link check.
// shortcut: hides the resets, does not stop them; move the worker to its own domain to remove the cause.
async function steadyFetch(url,options,attempts=6){
  for(let attempt=1;;attempt++){
    try{return await fetch(url,options);}
    catch(error){if(attempt>=attempts||options?.signal?.aborted)throw error;await new Promise(resolve=>setTimeout(resolve,250*attempt));}
  }
}
