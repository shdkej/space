chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(sender.id!==chrome.runtime.id||location.origin!=='__TRIPCLIP_ORIGIN__')return;
  if(msg.type==='tripclip-ready'){respond(true);return}
  if(msg.type==='tripclip-records'&&Array.isArray(msg.records)){
    document.dispatchEvent(new CustomEvent('tripclip-history-import',{detail:JSON.stringify(msg.records)}));
    respond(true);
  }
});
