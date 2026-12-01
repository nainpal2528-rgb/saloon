// CUTSYNC frontend interactions
(function(){
  const Q=CUTSYNC_QUEUE,D=CUTSYNC_DATA,$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
  let selectedServices=[],selectedBarber="auto",currentBarber="b1",activeChat=null,lastBookingId=null,bookingMode="now";
  const money=n=>"₹"+n.toLocaleString("en-IN");
  const fmt=t=>new Date(t).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"});
  const mins=t=>Math.max(0,Math.ceil((t-Date.now())/60000));
  const barberName=id=>D.barbers.find(b=>b.id===id)?.name||"—";
  const localInputValue=d=>{const pad=n=>String(n).padStart(2,"0");return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`};
  const dateLabel=t=>new Date(t).toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
  function preferredAppointmentAt(){
    if(bookingMode==="now")return Date.now();
    const field=$("#appointmentDateTime");
    if(!field?.value)throw Error("Please choose your preferred date and time.");
    const selected=new Date(field.value),now=new Date(),max=new Date();max.setDate(max.getDate()+7);max.setHours(23,59,59,999);
    if(Number.isNaN(selected.getTime())||selected.getTime()<=Date.now()+60000)throw Error("Please choose a future time.");
    if(selected>max)throw Error("You can book up to the next 7 days only.");
    if(bookingMode==="today"&&selected.toDateString()!==now.toDateString())throw Error("For Later today, please choose today's date.");
    if(bookingMode==="advance"&&selected.toDateString()===now.toDateString())throw Error("Advance booking starts from tomorrow. Choose Later today for today's visit.");
    const open=new Date(selected);open.setHours(D.settings.openingHour??9,0,0,0);
    const close=new Date(selected);close.setHours(D.settings.closingHour??21,0,0,0);
    if(selected<open||selected>close)throw Error("Please choose a time during salon opening hours.");
    return selected.getTime();
  }
  function updateAppointmentPicker(){
    const wrap=$("#appointmentPicker"),field=$("#appointmentDateTime"),help=$("#appointmentHelp");
    if(!wrap||!field)return;
    wrap.classList.toggle("hidden",bookingMode==="now");
    const now=new Date(),min=new Date(now),max=new Date(now);
    if(bookingMode==="today"){
      min.setMinutes(Math.ceil((min.getMinutes()+1)/15)*15,0,0);
      const opening=new Date(now);opening.setHours(D.settings.openingHour??9,0,0,0);
      if(min<opening)min.setTime(opening.getTime());
      max.setHours(D.settings.closingHour??21,0,0,0);
      field.min=localInputValue(min);field.max=localInputValue(max);
      if(!field.value||new Date(field.value)<min||new Date(field.value)>max){
        const suggestion=new Date(min);suggestion.setMinutes(Math.ceil(suggestion.getMinutes()/30)*30,0,0);
        field.value=localInputValue(suggestion);
      }
      help.textContent="Pick a time today during salon opening hours. We’ll check the queue before confirming.";
    }else if(bookingMode==="advance"){
      min.setDate(min.getDate()+1);min.setHours(D.settings.openingHour??9,0,0,0);
      max.setDate(now.getDate()+7);max.setHours(D.settings.closingHour??21,0,0,0);
      field.min=localInputValue(min);field.max=localInputValue(max);
      if(!field.value||new Date(field.value)<min||new Date(field.value)>max)field.value=localInputValue(min);
      help.textContent="Choose any date from tomorrow through the next 7 days, during salon opening hours.";
    }
  }
  if($("#bookingModeGrid")){
    updateAppointmentPicker();
    $$("#bookingModeGrid [data-booking-mode]").forEach(btn=>btn.onclick=()=>{
      bookingMode=btn.dataset.bookingMode;
      $$("#bookingModeGrid [data-booking-mode]").forEach(x=>x.classList.toggle("active",x===btn));
      updateAppointmentPicker();renderSummary();
    });
    $("#appointmentDateTime").addEventListener("change",renderSummary);
  }
  function toast(msg){const el=document.createElement("div");el.className="toast";el.textContent=msg;$("#toastRegion").append(el);setTimeout(()=>el.remove(),3400)}
  const notify=(title,message)=>window.CUTSYNC_NOTIFY?.send(title,message);
  const notificationButton=$("#enableNotifications");
  if(notificationButton){
    if(!window.CUTSYNC_NOTIFY?.supported){notificationButton.textContent="Notifications unavailable";notificationButton.disabled=true;}
    else if(Notification.permission==="granted")notificationButton.textContent="Notifications enabled ✓";
    notificationButton.onclick=async()=>{try{await window.CUTSYNC_NOTIFY.enable();notificationButton.textContent="Notifications enabled ✓";notify("CUTSYNC notifications enabled","You’ll get booking and queue updates on this device.");toast("Notifications are now enabled on this device.")}catch(e){toast(e.message)}};
  }
  function switchView(name){$$(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+name));$$(".nav-tab").forEach(b=>b.classList.toggle("active",b.dataset.view===name));if(name==="barber")renderBarber();if(name==="admin")renderAdmin();if(name==="customer")renderCustomer()}
  $$("[data-view]").forEach(b=>b.addEventListener("click",()=>switchView(b.dataset.view)));
  $$("[data-go]").forEach(b=>b.addEventListener("click",()=>{switchView(b.dataset.go);document.querySelector(".portal-nav").scrollIntoView({behavior:"smooth"})}));
  function renderServices(){
    $("#serviceGrid").innerHTML=D.services.map(s=>`<button class="service-card ${selectedServices.includes(s.id)?"selected":""}" data-service="${s.id}"><span class="service-icon">${s.icon}</span><strong>${s.name}</strong><small>${s.description}</small><div class="service-bottom"><span>${s.duration} min</span><span>${money(s.price)}</span></div></button>`).join("");
    $$("#serviceGrid [data-service]").forEach(b=>b.onclick=()=>{const id=b.dataset.service;selectedServices=selectedServices.includes(id)?selectedServices.filter(x=>x!==id):[...selectedServices,id];renderCustomer()});
  }
  function renderBarberChoices(){
    const options=[{id:"auto",name:"First available",label:"Auto-select",initials:"✦"},...D.barbers];
    $("#barberChoices").innerHTML=options.map(b=>{const eta=b.id==="auto"?Math.min(...D.barbers.map(x=>Q.estimate(x.id))):Q.estimate(b.id);return `<button class="barber-option ${selectedBarber===b.id?"selected":""}" data-barber="${b.id}"><span class="avatar">${b.initials||"✦"}</span><strong>${b.name}</strong><small>${b.id==="auto"?"Available soon":`Available at ${fmt(eta)}`}</small></button>`}).join("");
    $$("#barberChoices [data-barber]").forEach(b=>b.onclick=()=>{selectedBarber=b.dataset.barber;renderCustomer()});
  }
  function calculateBooking(){
    if(!selectedServices.length)return null;
    let preferredAt;
    try{preferredAt=preferredAppointmentAt()}catch(_){return null}
    const ids=selectedBarber==="auto"?D.barbers.map(b=>b.id):[selectedBarber];
    const candidates=ids.map(id=>({id,start:Q.estimate(id,preferredAt)})).sort((a,b)=>a.start-b.start);
    return {...candidates[0],duration:Q.duration(selectedServices),price:Q.price(selectedServices),preferredAt};
  }
  function renderSummary(){
    const total=Q.duration(selectedServices),price=Q.price(selectedServices);
    $("#selectedSummary").innerHTML=selectedServices.length?Q.servicesFor(selectedServices).map(s=>`<div class="summary-line"><span>${s.name} · ${s.duration} min</span><strong>${money(s.price)}</strong></div>`).join(""):`<div class="empty-state">Select a service to see your booking estimate.</div>`;
    $("#totalDuration").textContent=total+" min";$("#totalPrice").textContent=money(price);
    const calc=calculateBooking();$("#bookingEta").textContent=calc?(dateLabel(calc.start)+" · "+fmt(calc.start)):"—";$("#bookingEtaNote").textContent=calc?`${barberName(calc.id)} · ${calc.duration} min service${bookingMode==="now"?" · live queue":" · estimated slot"}`:"Select a service and visit time to see your estimate.";
  }
  function renderCustomer(){
    renderServices();renderBarberChoices();renderSummary();renderTracking();
  }
  function renderTracking(){
    const b=Q.getSelected()|| (lastBookingId?Q.getBooking(lastBookingId):null);
    if(!b||["completed","cancelled"].includes(b.status))return;
    $("#trackingPanel").classList.remove("hidden");
    const list=Q.schedule(b.barberId);const item=list.find(x=>x.booking.id===b.id);const eta=item?.start||Date.now();
    $("#myStatus").textContent=({waiting:"Waiting","in-service":"In service",completed:"Completed",cancelled:"Cancelled"}[b.status]||b.status);$("#trackingEta").textContent=dateLabel(eta)+" · "+fmt(eta);$("#trackingCountdown").textContent=mins(eta)===0?"It’s almost your turn!":`About ${mins(eta)} min to go`;
    $("#trackingToken").textContent=b.token;$("#trackingBarber").textContent=barberName(b.barberId);
    $("#trackingAhead").textContent=Math.max(0,list.findIndex(x=>x.booking.id===b.id));
    $("#trackingNotice").textContent=b.status==="in-service"?"Your service is in progress.":b.appointmentAt>Date.now()+10*60000?`Your visit is booked for ${dateLabel(b.appointmentAt)} at ${fmt(b.appointmentAt)}.`:mins(eta)<=10?"Your turn is coming up soon. Please head to the salon.":"You can relax nearby. We’ll let you know if the timing changes.";
    $("#bookingResult").classList.remove("hidden");$("#resultToken").textContent=b.token;$("#resultEta").textContent="ETA "+dateLabel(eta)+" · "+fmt(eta);
    $("#resultMessage").textContent=`${b.name}, your ${Q.servicesFor(b.serviceIds).map(s=>s.name).join(" + ")} booking with ${barberName(b.barberId)} is confirmed. Pay after your service.`;
    renderChat("customerChatMessages",b.id);
  }
  $("#confirmBooking").onclick=()=>{
    try{
      const appointmentAt=preferredAppointmentAt();
      const b=Q.createBooking({name:$("#customerName").value,phone:$("#customerPhone").value,serviceIds:selectedServices,barberId:selectedBarber,appointmentAt,bookingType:bookingMode});
      lastBookingId=b.id;selectedServices=[];selectedBarber="auto";bookingMode="now";if($("#bookingModeGrid")){$$("#bookingModeGrid [data-booking-mode]").forEach(x=>x.classList.toggle("active",x.dataset.bookingMode==="now"));updateAppointmentPicker()}toast("Booking confirmed. Your token is "+b.token);notify("Booking confirmed · "+b.token,`Your booking with ${barberName(b.barberId)} is confirmed for ${dateLabel(b.appointmentAt)} at ${fmt(b.appointmentAt)}. Pay after your service.`);const eta=Q.schedule(b.barberId).find(x=>x.booking.id===b.id)?.start;if(eta)window.CUTSYNC_NOTIFY?.scheduleTurn(eta);renderCustomer();$("#bookingResult").scrollIntoView({behavior:"smooth",block:"center"});
    }catch(e){
      if(e.existingBooking){lastBookingId=e.existingBooking.id;Q.all().selectedCustomer=e.existingBooking.id;Q.save();renderCustomer();toast(e.message+" Your existing booking is shown below.");$("#trackingPanel").scrollIntoView({behavior:"smooth",block:"center"});}
      else toast(e.message);
    }
  };
  $("#showMyBooking").onclick=()=>$("#trackingPanel").scrollIntoView({behavior:"smooth"});
  $("#lateFive").onclick=()=>{const b=Q.getSelected()||Q.getBooking(lastBookingId);if(!b)return toast("Please book first.");const updated=Q.markLate(b.id,10);toast("Late update sent to "+barberName(updated.barberId)+". Your existing token stays the same.");notify("Running 10 minutes late",`Your update for ${b.token} has been saved.`);renderAll()};
  $("#requestReschedule").onclick=()=>{const b=Q.getSelected()||Q.getBooking(lastBookingId);if(!b)return toast("Please book first.");Q.reschedule(b.id);toast("Your reschedule request has been sent.");renderAll()};
  $("#newToken").onclick=()=>{const b=Q.getSelected()||Q.getBooking(lastBookingId);if(!b)return toast("Please book first.");const updated=Q.newToken(b.id);toast(`Queue updated. Your new token is ${updated.token}. Only one entry will appear in the barber queue.`);notify("Queue updated",`Your new token is ${updated.token}. Your place in the queue has been updated.`);renderAll()};
  function renderChat(target,id){
    const box=$("#"+target),msgs=Q.messagesFor(id);box.innerHTML=msgs.length?msgs.map(m=>`<div class="chat-bubble ${m.sender==="customer"?"mine":""}">${escapeHtml(m.text)}<small>${m.sender==="customer"?"Customer":"Barber"} · ${fmt(m.time)}</small></div>`).join(""):`<div class="chat-empty">No messages yet. Start the conversation.</div>`;
    box.scrollTop=box.scrollHeight;
  }
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
  $("#customerChatForm").onsubmit=e=>{e.preventDefault();const b=Q.getSelected()||Q.getBooking(lastBookingId),v=$("#customerChatInput").value.trim();if(!b||!v)return;Q.sendMessage(b.id,"customer",v);$("#customerChatInput").value="";renderAll();toast("Your message has been sent to the barber.")};
  function renderBarber(){
    const id=currentBarber,all=Q.activeFor(id),active=all.find(b=>b.status==="in-service"),queue=Q.schedule(id);
    $("#barberStatus").textContent=active?"In service":"Available";
    $("#currentServiceCard").innerHTML=active?`<span class="eyebrow">${active.token} · Current customer</span><h4>${escapeHtml(active.name)}</h4><p>${Q.servicesFor(active.serviceIds).map(s=>s.name).join(" + ")} · ${active.remainingDuration||active.duration} min estimated duration</p><p style="margin-top:8px">Mobile: ${active.phone}</p>`:`<div class="empty-state">No active service right now. The next customer will appear here.</div>`;
    const readyNext=queue.find(x=>x.booking.status!=="in-service"&&x.start<=Date.now()+60000);
    $("#startService").disabled=!!active||!readyNext;$("#completeService").disabled=!active;
    $("#barberQueueCount").textContent=all.length+" Customer In queue";
    const waiting=queue.filter(x=>x.booking.status!=="in-service");
    $("#barberQueueList").innerHTML=waiting.length?waiting.map(x=>{const future=x.start>Date.now()+10*60000;return `<div class="queue-item ${x.booking.lateNotice?"queue-item-late":""}"><div><strong>${x.booking.token} · ${escapeHtml(x.booking.name)}</strong><small>${Q.servicesFor(x.booking.serviceIds).map(s=>s.name).join(" + ")}${x.booking.lateNotice?` · <b class="late-flag">${escapeHtml(x.booking.lateNotice.label||`Running ${x.booking.lateNotice.minutes} min late`)}</b>`:""}</small>${x.booking.bookingType!=="now"?`<small class="advance-flag">Advance booking · ${dateLabel(x.booking.appointmentAt)} · ${fmt(x.booking.appointmentAt)}</small>`:""}${x.booking.updatedAt?`<small class="queue-updated">Updated ${fmt(x.booking.updatedAt)}</small>`:""}</div><div class="queue-time">${dateLabel(x.start)}<strong>${fmt(x.start)}</strong><small>${future?"Scheduled":x.wait+" min left"}</small></div></div>`}).join(""):`<div class="empty-state">No customers are waiting right now.</div>`;
    const convos=[...new Set(Q.all().messages.map(m=>m.bookingId))].map(bid=>Q.getBooking(bid)).filter(Boolean).filter(b=>b.barberId===id);
    $("#inboxList").innerHTML=convos.length?convos.map(b=>`<button class="inbox-person ${activeChat===b.id?"active":""}" data-chat="${b.id}"><strong>${escapeHtml(b.name)} · ${b.token}</strong><small>${Q.messagesFor(b.id).slice(-1)[0]?.text||"Open chat"}</small></button>`).join(""):`<div class="empty-state">No customer messages yet.</div>`;
    $$("#inboxList [data-chat]").forEach(btn=>btn.onclick=()=>{activeChat=btn.dataset.chat;renderBarber();renderChat("barberChatMessages",activeChat)});
    if(activeChat&&Q.getBooking(activeChat))renderChat("barberChatMessages",activeChat);
  }
  $("#barberSelect").onchange=e=>{currentBarber=e.target.value;activeChat=null;renderBarber()};
  $("#startService").onclick=()=>{const next=Q.schedule(currentBarber).find(x=>x.booking.status!=="in-service"&&x.start<=Date.now()+60000);const b=next?.booking;if(!b)return toast("No booking is due yet. Check the upcoming schedule.");try{Q.start(b.id);toast("Service started · "+b.token);notify("Service started",`${b.name}’s service has started.`);renderAll()}catch(e){toast(e.message)}};
  $("#completeService").onclick=()=>{const b=Q.activeFor(currentBarber).find(x=>x.status==="in-service");if(!b)return;Q.complete(b.id);toast("Service completed. Collect payment at the salon.");notify("Your service is complete",`${b.name}, your service is complete. Please pay at the counter.`);renderAll()};
  $$(".delay-buttons button").forEach(btn=>btn.onclick=()=>{const b=Q.activeFor(currentBarber).find(x=>x.status==="in-service");if(!b)return toast("Start a service first.");try{Q.extend(b.id,Number(btn.dataset.delay));notify("Service taking a little longer",`${b.name}, your estimated turn has been updated.`);toast("Queue time extended by +"+btn.dataset.delay+" min.");renderAll()}catch(e){toast(e.message)}});
  $("#toggleBreak").onclick=()=>{const on=$("#toggleBreak").dataset.on!=="true";$("#toggleBreak").dataset.on=String(on);$("#toggleBreak").textContent=on?"End break":"Start break";Q.setBreak(currentBarber,on);toast(on?"Break started.":"Break ended.");renderAll()};
  $("#barberChatForm").onsubmit=e=>{e.preventDefault();const v=$("#barberChatInput").value.trim();if(!activeChat||!v)return;Q.sendMessage(activeChat,"barber",v);$("#barberChatInput").value="";renderAll();toast("Your reply has been sent to the customer.")};
  function renderAdmin(){
    const bookings=Q.all().bookings,active=bookings.filter(b=>!["completed","cancelled","noshow"].includes(b.status)),completed=bookings.filter(b=>b.status==="completed");
    $("#adminStats").innerHTML=[["Total bookings",bookings.length,"All bookings so far"],["In queue",active.length,"Waiting and in service"],["Completed",completed.length,"Completed services"],["Payment pending",completed.filter(b=>b.payment!=="Paid").length,"Collect after service"]].map(x=>`<div class="stat-card"><small>${x[0]}</small><strong>${x[1]}</strong><span>${x[2]}</span></div>`).join("");
    $("#adminBarbers").innerHTML=D.barbers.map(b=>{const activeB=Q.activeFor(b.id),now=activeB.find(x=>x.status==="in-service");return `<div class="admin-barber"><div><strong>${b.name} · ${b.label}</strong><small>${now?`Serving ${now.token} · ${now.name}`:activeB.length?`${activeB.length} in queue`:"No active bookings"}</small></div><span class="status-pill">${now?"In service":"Available"}</span></div>`}).join("");
    $("#adminBookings").innerHTML=bookings.length?bookings.slice().reverse().map(b=>{const eta=Q.schedule(b.barberId).find(x=>x.booking.id===b.id)?.start;return `<tr><td><strong>${b.token}</strong></td><td>${escapeHtml(b.name)}</td><td>${barberName(b.barberId)}</td><td>${b.status==="completed"?"Completed":b.status==="in-service"?"In service":eta?`${dateLabel(eta)} · ${fmt(eta)}${b.bookingType!=="now"?" · Advance":""}`:b.status}</td><td><span class="payment-tag">${b.payment}</span></td></tr>`}).join(""):`<tr><td colspan="5" class="empty-state">No bookings yet.</td></tr>`;
    $("#activityFeed").innerHTML=Q.all().activity.slice(0,8).map(a=>`<div class="activity-item"><i class="activity-dot"></i><div>${escapeHtml(a.text)}<small>${new Date(a.time).toLocaleString()}</small></div></div>`).join("");
  }
  function renderHero(){
    const active=D.barbers.map(b=>({barber:b,queue:Q.activeFor(b.id),eta:Q.estimate(b.id)}));
    $("#heroWaiting").textContent=active.reduce((n,x)=>n+x.queue.length,0);
    const next=active.filter(x=>x.queue.length).sort((a,b)=>a.eta-b.eta)[0];$("#heroNext").textContent=next?mins(next.eta)+"m":"—";
    $("#heroBarberList").innerHTML=active.map(x=>`<div class="mini-barber"><span>${x.barber.name} <small>· ${x.barber.label}</small></span><span class="mini-status">${x.queue.some(b=>b.status==="in-service")?"In service":x.queue.length?"Has bookings":"Available"}</span></div>`).join("");
  }
  function renderAll(){renderCustomer();renderBarber();renderAdmin();renderHero()}
  $("#resetDemo").onclick=()=>{if(confirm("Do you want to clear all CUTSYNC demo bookings and messages?")){Q.reset();selectedServices=[];selectedBarber="auto";lastBookingId=null;activeChat=null;$("#bookingResult").classList.add("hidden");$("#trackingPanel").classList.add("hidden");toast("Demo has been reset.");renderAll()}};
  // Keep separate customer/barber tabs in sync on the same browser and device.
  window.addEventListener("cutsync:sync",event=>{
    const {previous,current}=event.detail||{};
    renderAll();
    if(document.body.dataset.role==="barber" && current){
      const oldBookings=new Map((previous?.bookings||[]).map(b=>[b.id,b]));
      current.bookings.forEach(b=>{const old=oldBookings.get(b.id);if(b.lateNotice&&b.lateNotice.at!==old?.lateNotice?.at)notify("Customer late arrival update",`${b.name} (${b.token})  is ${b.lateNotice.minutes} min late.`)});
      if((current.messages||[]).length>(previous?.messages||[]).length){const m=current.messages[current.messages.length-1];if(m?.sender==="customer"){const b=current.bookings.find(x=>x.id===m.bookingId);notify("New customer message",`${b?.name||"Customer"}: ${m.text}`)}}
    }
    if(document.body.dataset.role==="customer" && current){
      const oldMessages=previous?.messages||[];
      if((current.messages||[]).length>oldMessages.length){const m=current.messages[current.messages.length-1];if(m?.sender==="barber")notify("Barber replied",m.text)}
      const oldBookings=new Map((previous?.bookings||[]).map(b=>[b.id,b]));
      current.bookings.forEach(b=>{const old=oldBookings.get(b.id);if(old&&old.status!==b.status)notify("Booking update",`${b.token} status: ${b.status==="in-service"?"Your service has started.":b.status==="completed"?"Your service is complete":"Booking updated"}`)});
    }
  });
  // Demo queue clock refreshes displayed ETAs. Cross-device live sync needs the backend.
  renderAll();setInterval(()=>{Q.refresh();renderHero();renderSummaryIfVisible()},10000);
  function renderSummaryIfVisible(){if(!$("#view-customer").classList.contains("active"))return;renderSummary();renderTracking()}
})();