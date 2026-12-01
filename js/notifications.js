// Browser notifications for the frontend demo. Real background push requires a backend + VAPID.
(function(){
  const supported = "Notification" in window;
  window.CUTSYNC_NOTIFY = {
    supported,
    async enable(){ if(!supported) throw new Error("This browser does not support notifications."); const p=await Notification.requestPermission(); if(p!=="granted") throw new Error("Please allow notifications in browser settings."); return p; },
    send(title, body){ if(!supported || Notification.permission!=="granted") return false; try { if(navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(reg=>reg.showNotification(title,{body,icon:"assets/icon.svg",badge:"assets/icon.svg",tag:"cutsync-update",renotify:true})); else new Notification(title,{body,icon:"assets/icon.svg"}); return true; } catch(e){ console.warn(e); return false; } },
    scheduleTurn(eta){ [15,5].forEach((lead,i)=>{ const delay=eta-Date.now()-lead*60000; if(delay>0 && delay<2147480000) setTimeout(()=>this.send("Your CUTSYNC turn is near",`Estimated start in about ${lead} minutes. Please head to the salon.`),delay); }); }
  };
  if("serviceWorker" in navigator && location.protocol.startsWith("http")) window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(console.warn));
})();
