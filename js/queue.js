// CUTSYNC queue engine — local demo. Use a server API for production multi-device booking.
(function(){
  const KEY="cutsync_demo_v1", terminal=["completed","cancelled","noshow"];
  const seed=()=>({bookings:[],messages:[],activity:[{text:"CUTSYNC demo workspace started.",time:Date.now()}],nextToken:1,selectedCustomer:null,selectedChat:null});
  const copy=s=>JSON.parse(JSON.stringify(s));
  function read(){try{return JSON.parse(localStorage.getItem(KEY))||seed()}catch(e){return seed()}}
  let state=read();
  function save(){
    const previous=copy(read());
    localStorage.setItem(KEY,JSON.stringify(state));
    window.dispatchEvent(new CustomEvent("cutsync:sync",{detail:{previous,current:copy(state)}}));
  }
  window.addEventListener("storage",e=>{
    if(e.key!==KEY||!e.newValue)return;
    const previous=copy(state);
    try{state=JSON.parse(e.newValue)||seed()}catch(_){return}
    window.dispatchEvent(new CustomEvent("cutsync:sync",{detail:{previous,current:copy(state)}}));
  });
  function log(text){state.activity.unshift({text,time:Date.now()});state.activity=state.activity.slice(0,50)}
  function servicesFor(ids){return (ids||[]).map(id=>CUTSYNC_DATA.services.find(s=>s.id===id)).filter(Boolean)}
  function duration(ids){return servicesFor(ids).reduce((n,s)=>n+s.duration,0)}
  function price(ids){return servicesFor(ids).reduce((n,s)=>n+s.price,0)}
  function activeFor(barberId){
    return state.bookings.filter(b=>b.barberId===barberId&&!terminal.includes(b.status))
      .sort((a,b)=>{
        if(a.status==="in-service"&&b.status!=="in-service")return -1;
        if(b.status==="in-service"&&a.status!=="in-service")return 1;
        return (a.appointmentAt||a.queueOrder||a.createdAt)-(b.appointmentAt||b.queueOrder||b.createdAt);
      });
  }
  function schedule(barberId){
    const list=activeFor(barberId),now=Date.now();
    let cursor=now+(window.CUTSYNC_RUNTIME?.breaks?.[barberId]||0)*60000;
    return list.map(b=>{
      let start,end;
      if(b.status==="in-service"&&b.startedAt){
        start=b.startedAt;
        end=Math.max(now,b.manualEndAt||0,b.startedAt+(b.remainingDuration??b.duration)*60000);
      }else{
        start=Math.max(cursor,b.earliestAt||0,b.appointmentAt||0);
        end=start+(b.remainingDuration??b.duration)*60000;
      }
      const item={booking:b,start,end,wait:Math.max(0,Math.ceil((start-now)/60000))};
      cursor=end+CUTSYNC_DATA.settings.bufferMinutes*60000;
      return item;
    });
  }
  function estimate(barberId,preferredAt){
    const list=schedule(barberId);
    const freeAt=list.length?list[list.length-1].end+CUTSYNC_DATA.settings.bufferMinutes*60000:
      Date.now()+(window.CUTSYNC_RUNTIME?.breaks?.[barberId]||0)*60000;
    return Math.max(freeAt,Number(preferredAt)||0);
  }
  function bestBarber(preferredAt){
    return CUTSYNC_DATA.barbers.map(b=>({id:b.id,start:estimate(b.id,preferredAt),count:activeFor(b.id).length}))
      .sort((a,b)=>a.start-b.start||a.count-b.count)[0].id;
  }
  function findActiveByPhone(phone){
    const clean=String(phone||"").replace(/\D/g,"");
    return state.bookings.find(b=>b.phone===clean&&!terminal.includes(b.status))||null;
  }
  function createBooking({name,phone,serviceIds,barberId,appointmentAt,bookingType}){
    const cleanPhone=String(phone||"").replace(/\D/g,""),ids=[...new Set(serviceIds||[])],preferredAt=Number(appointmentAt)||Date.now(),now=Date.now();
    if(!ids.length)throw Error("Please select at least one service.");
    if(!/^\d{10}$/.test(cleanPhone))throw Error("Enter a valid 10-digit mobile number.");
    if(preferredAt<now-60000)throw Error("Please choose a future date and time.");
    const lastBookable=new Date(now);lastBookable.setDate(lastBookable.getDate()+7);lastBookable.setHours(23,59,59,999);
    if(preferredAt>lastBookable.getTime())throw Error("Advance booking is available for the next 7 days only.");
    const existing=findActiveByPhone(cleanPhone);
    if(existing){const err=new Error(`You already have an active booking (${existing.token}). Please use your current booking.`);err.existingBooking=existing;throw err}
    const assigned=barberId==="auto"?bestBarber(preferredAt):barberId;
    const total=duration(ids);
    const b={
      id:"bk_"+now+"_"+Math.random().toString(36).slice(2,7),
      token:"CS-"+String(state.nextToken++).padStart(3,"0"),
      name:String(name||"").trim()||"Guest",phone:cleanPhone,serviceIds:ids,barberId:assigned,
      duration:total,remainingDuration:total,price:price(ids),status:"waiting",
      createdAt:now,queueOrder:preferredAt,appointmentAt:preferredAt,
      bookingType:bookingType|| (preferredAt>now+5*60000?"advance":"now"),
      earliestAt:preferredAt,startedAt:null,manualEndAt:null,
      lateCount:0,lateNotice:null,updatedAt:now,payment:"Unpaid",notes:""
    };
    state.bookings.push(b);state.selectedCustomer=b.id;
    log(`${b.token} booked by ${b.name} with ${CUTSYNC_DATA.barbers.find(x=>x.id===assigned).name} for ${new Date(preferredAt).toLocaleString()}.`);
    save();return b;
  }
  function getBooking(id){return state.bookings.find(b=>b.id===id)}
  function getSelected(){return getBooking(state.selectedCustomer)}
  function moveToEnd(b,reason){
    const now=Date.now();b.status="waiting";b.startedAt=null;b.manualEndAt=null;
    b.appointmentAt=now;b.earliestAt=now;b.queueOrder=now+Math.random();
    b.lateCount=(b.lateCount||0)+1;b.updatedAt=now;
    log(`${b.token} moved to the end of ${CUTSYNC_DATA.barbers.find(x=>x.id===b.barberId).name}'s queue: ${reason}.`);
  }
  function markLate(id,mins){
    const b=getBooking(id);if(!b||terminal.includes(b.status))return null;
    const now=Date.now(),requested=Math.max(1,Number(mins)||10);
    b.lateNotice={minutes:requested,at:now,label:`Running ${requested} min late`};b.updatedAt=now;
    b.appointmentAt=Math.max(b.appointmentAt||0,now+requested*60000);b.earliestAt=b.appointmentAt;
    log(`${b.token}: customer reported running ${requested} minutes late.`);
    save();return b;
  }
  function reschedule(id){const b=getBooking(id);if(!b||terminal.includes(b.status))return null;moveToEnd(b,"customer requested reschedule");save();return b}
  function newToken(id){
    const b=getBooking(id);if(!b||terminal.includes(b.status))return null;
    const old=b.token;moveToEnd(b,"customer rejoined queue");
    b.token="CS-"+String(state.nextToken++).padStart(3,"0");b.lateNotice=null;b.updatedAt=Date.now();
    log(`${old} was replaced by ${b.token}; the existing booking row was updated.`);
    save();return b;
  }
  function start(id){
    const b=getBooking(id);if(!b||terminal.includes(b.status))return null;
    const item=schedule(b.barberId).find(x=>x.booking.id===id);
    if(item&&item.start>Date.now()+60000)throw Error(`This booking is scheduled for ${new Date(item.start).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}.`);
    const current=activeFor(b.barberId).find(x=>x.status==="in-service");
    if(current&&current.id!==id)throw Error("This barber already has an active service.");
    b.status="in-service";b.startedAt=Date.now();b.remainingDuration=b.duration;b.manualEndAt=null;b.updatedAt=Date.now();
    log(`${b.token} service started.`);save();return b;
  }
  function extend(id,mins){
    const b=getBooking(id);if(!b||b.status!=="in-service")throw Error("Start a service before adding delay.");
    b.remainingDuration=(b.remainingDuration||b.duration)+mins;b.manualEndAt=b.startedAt+b.remainingDuration*60000;b.updatedAt=Date.now();
    log(`${b.token} service extended by ${mins} minutes.`);save();return b;
  }
  function complete(id){const b=getBooking(id);if(!b)return null;b.status="completed";b.completedAt=Date.now();b.updatedAt=Date.now();b.payment="Due at salon";log(`${b.token} service completed. Payment due at salon.`);save();return b}
  function setBreak(id,on){window.CUTSYNC_RUNTIME=window.CUTSYNC_RUNTIME||{breaks:{}};window.CUTSYNC_RUNTIME.breaks[id]=on?30:0;log(`${CUTSYNC_DATA.barbers.find(x=>x.id===id).name} ${on?"started":"ended"} a break.`);save()}
  function sendMessage(bookingId,sender,text){
    const b=getBooking(bookingId);if(!b)throw Error("No booking selected.");
    const clean=String(text||"").trim();if(!clean)throw Error("Type a message first.");
    const msg={id:"m_"+Date.now()+"_"+Math.random().toString(36).slice(2,7),bookingId,sender,text:clean,time:Date.now()};
    state.messages.push(msg);log(`New ${sender==="customer"?"customer":"barber"} message for ${b.token}.`);save();return msg;
  }
  function messagesFor(id){return state.messages.filter(m=>m.bookingId===id)}
  function all(){return state}function refresh(){state=read();return state}function reset(){state=seed();save()}
  window.CUTSYNC_QUEUE={all,save,log,servicesFor,duration,price,activeFor,schedule,estimate,bestBarber,findActiveByPhone,createBooking,getBooking,getSelected,markLate,reschedule,newToken,start,extend,complete,setBreak,sendMessage,messagesFor,refresh,reset};
})();