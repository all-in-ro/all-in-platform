import { useEffect, useRef, useState } from "react";

// Browser view telemetry is deliberately separate from authentication heartbeats.
// No storage/cookie/session inspection, input contents, full URLs or key logging.
// It never extends a login or interprets a network failure as a logout.
export function useAifSecurityAuditConfig(api:string) {
  const [enabled,setEnabled]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    void fetch(`${api}/auth/audit-config`,{credentials:"include",cache:"no-store",signal:controller.signal})
      .then(async r=>{if(r.ok){const data=await r.json();if(!controller.signal.aborted)setEnabled(data.enabled===true);}}).catch(()=>{});
    return ()=>controller.abort();
  },[api]);
  return enabled;
}

// Mount only after the actual route has committed inside Suspense. The visit
// identifier is stable during a React StrictMode effect replay.
export function AifSecurityPageObserver({api,scope,page,enabled}:{api:string;scope:string;page:string;enabled:boolean}) {
  const lastActivity=useRef(0);
  const identity=useRef({scope,page});
  identity.current={scope,page};
  const [visitId]=useState(()=>typeof globalThis.crypto?.randomUUID === "function" ? globalThis.crypto.randomUUID() : "");
  useEffect(()=>{
    if(!enabled||!scope||page==="login")return;
    const controller=new AbortController();
    let lastTick=Date.now(),seconds=0,visibleSeconds=0,busy=false,disposed=false;
    lastActivity.current=0;
    const stillCurrent=()=>!disposed&&identity.current.scope===scope&&identity.current.page===page;
    const post=async(kind:"open"|"pulse",active=0,visible=0,final=false)=>{
      if(!final&&!stillCurrent())return;
      try{await fetch(`${api}/auth/audit-view`,{method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json","X-AllIn-Session-Scope":scope},body:JSON.stringify({kind,page,visitId,seconds:active,visibleSeconds:visible}),...(final?{keepalive:true}:{signal:controller.signal})});}catch{/* Business/auth flows remain independent. */}
    };
    // These are only boolean interaction signals. No event target, key or input
    // value is read. Hidden tabs and automated refreshes do not count as active.
    const mark=(event:Event)=>{if(stillCurrent()&&event.isTrusted&&document.visibilityState==="visible")lastActivity.current=Date.now();};
    const names=["pointerdown","keydown","wheel","touchstart"] as const;
    const options={capture:true,passive:true} as const;
    names.forEach(name=>window.addEventListener(name,mark,options));
    const tick=()=>{
      const now=Date.now();
      const elapsed=Math.max(0,Math.min(5,(now-lastTick)/1000));lastTick=now;
      if(document.visibilityState==="visible"){visibleSeconds=Math.min(30,visibleSeconds+elapsed);if(lastActivity.current>0&&now-lastActivity.current<=60_000)seconds=Math.min(30,seconds+elapsed);}
    };
    const flushPartial=(final=false)=>{const visible=Math.floor(visibleSeconds),active=Math.min(visible,Math.floor(seconds));if(visible<1)return;visibleSeconds=0;seconds=0;void post("pulse",active,visible,final);};
    const visibility=()=>{lastTick=Date.now();if(document.visibilityState!=="visible"){flushPartial(true);lastActivity.current=0;}};
    const pageHide=()=>{tick();flushPartial(true);};
    document.addEventListener("visibilitychange",visibility);
    window.addEventListener("pagehide",pageHide);
    let opened=false;
    const reportOpen=()=>{if(!opened&&stillCurrent()&&document.visibilityState==="visible"){opened=true;void post("open");}};
    const frame=window.requestAnimationFrame(reportOpen);
    document.addEventListener("visibilitychange",reportOpen,{signal:controller.signal});
    const sample=window.setInterval(tick,5000);
    const flush=window.setInterval(()=>{tick();if(busy||!stillCurrent()||visibleSeconds<1)return;const visible=Math.floor(visibleSeconds),active=Math.min(visible,Math.floor(seconds));visibleSeconds=0;seconds=0;busy=true;void post("pulse",active,visible).finally(()=>{busy=false;});},30000);
    // A final partial keepalive retains the original scope. A changed cookie
    // is rejected by the server, not attributed to the next user. Delivery is best effort.
    return ()=>{window.cancelAnimationFrame(frame);if(opened){tick();flushPartial(true);}disposed=true;controller.abort();window.clearInterval(sample);window.clearInterval(flush);names.forEach(name=>window.removeEventListener(name,mark,true));document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pagehide",pageHide);};
  },[api,enabled,scope,page,visitId]);
  return null;
}
