// CUTSYNC demo configuration and seed data
window.CUTSYNC_DATA = {
  services: [
    {id:"haircut",name:"Classic Haircut",description:"Wash, cut & finish",duration:30,price:299,icon:"✂️"},
    {id:"beard",name:"Beard Trim",description:"Shape, trim & finish",duration:20,price:149,icon:"🪒"},
    {id:"combo",name:"Haircut + Beard",description:"Complete grooming combo",duration:45,price:399,icon:"✨"},
    {id:"wash",name:"Hair Wash",description:"Cleanse & condition",duration:15,price:99,icon:"💧"},
    {id:"styling",name:"Hair Styling",description:"Style for your occasion",duration:15,price:199,icon:"💈"},
    {id:"facial",name:"Express Facial",description:"Refresh & rejuvenate",duration:40,price:499,icon:"🧖"}
  ],
  barbers: [
    {id:"b1",name:"Rahul",label:"Barber 01",initials:"R"},
    {id:"b2",name:"Arjun",label:"Barber 02",initials:"A"}
  ],
  settings: {graceMinutes:5,arrivalAlertMinutes:10,bufferMinutes:5,openingHour:9,closingHour:21}
};