const socket = io();
const $ = id => document.getElementById(id);
let mode = "text", matched = false, pc = null, localStream = null, ageOK = false;
const config = { iceServers:[{urls:"stun:stun.l.google.com:19302"}] };

$("year").textContent = new Date().getFullYear();
$("ageModal").style.display = "grid";
$("confirmAge").onclick = () => { ageOK=true; $("ageModal").style.display="none"; };
$("declineAge").onclick = () => { $("ageModal").innerHTML='<div class="modal-box"><h2>Access unavailable</h2><p>This chat is for adults aged 18 and over.</p></div>'; };
function status(s){ $("status").textContent=s; }
function controls(on){ $("nextBtn").disabled=!on; $("leaveBtn").disabled=!on; $("blockBtn").disabled=!on; $("reportBtn").disabled=!on; }
function clearVideos(){ $("remoteVideo").srcObject=null; $("remoteVideo").style.display="none"; $("localVideo").style.display="none"; }
function showMode(){ $("composer").style.display=mode==="text"?"flex":"none"; $("chatLog").style.display=mode==="text"?"flex":"none"; $("placeholder").style.display="flex"; clearVideos(); }
document.querySelectorAll(".mode").forEach(btn=>btn.onclick=async()=>{
  if(matched) return;
  mode=btn.dataset.mode;
  document.querySelectorAll(".mode").forEach(x=>x.classList.toggle("active",x===btn));
  showMode();
  if(mode==="video"){ $("stageTitle").textContent="Video chat"; $("stageText").textContent="Your camera and microphone will be requested when you connect."; }
  else { $("stageTitle").textContent="Your next hello is waiting."; $("stageText").textContent="Choose a chat mode and meet a random person from anywhere."; }
});
function addBubble(text,mine=false){const b=document.createElement("div");b.className="bubble"+(mine?" mine":"");b.textContent=text;$("chatLog").appendChild(b);$("chatLog").scrollTop=$("chatLog").scrollHeight;}
$("startBtn").onclick=()=>{if(!ageOK)return; $("startBtn").disabled=true;status("Finding someone…");socket.emit("find-partner",{mode});};
$("nextBtn").onclick=()=>{stopMedia();matched=false;controls(false);$("chatLog").innerHTML="";$("startBtn").disabled=true;status("Finding your next connection…");socket.emit("next-partner",{mode});};
$("leaveBtn").onclick=()=>{socket.emit("leave-chat");stopMedia();matched=false;controls(false);$("startBtn").disabled=false;status("You left the chat.");$("placeholder").style.display="flex";};
$("sendBtn").onclick=sendMessage;
$("messageInput").addEventListener("keydown",e=>{if(e.key==="Enter")sendMessage();});
function sendMessage(){const text=$("messageInput").value.trim();if(!text||!matched||mode!=="text")return;socket.emit("text-message",{text});addBubble(text,true);$("messageInput").value="";}
$("blockBtn").onclick=()=>{if(confirm("Block this person and end the chat?")){socket.emit("block-partner");stopMedia();}};
$("reportBtn").onclick=()=>{const reason=prompt("Why are you reporting this person?");if(reason){socket.emit("report-partner",{reason});stopMedia();}};
socket.on("searching",()=>status("Looking for a stranger. Please wait…"));
socket.on("matched",async(data)=>{
  matched=true;controls(true);status("You’re connected. Say hello!");
  $("placeholder").style.display=mode==="text"?"none":"none";
  if(mode==="video") await startVideo(!!data?.initiator);
});
socket.on("text-message",data=>{if(mode==="text")addBubble(data.text,false);});
socket.on("partner-left",()=>{matched=false;stopMedia();controls(false);$("startBtn").disabled=false;$("placeholder").style.display="flex";status("The other person left. Find someone new.");});
socket.on("blocked",()=>{matched=false;controls(false);$("startBtn").disabled=false;status("Partner blocked.");$("placeholder").style.display="flex";});
socket.on("reported",()=>{matched=false;controls(false);$("startBtn").disabled=false;status("Report submitted. Thank you for helping keep the community safe.");$("placeholder").style.display="flex";});
async function startVideo(initiator=false){
  try{
    localStream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});
    $("localVideo").srcObject=localStream;$("localVideo").style.display="block";
    $("remoteVideo").style.display="block";$("placeholder").style.display="none";
    pc=new RTCPeerConnection(config);
    localStream.getTracks().forEach(t=>pc.addTrack(t,localStream));
    pc.ontrack=e=>{$("remoteVideo").srcObject=e.streams[0];};
    pc.onicecandidate=e=>{if(e.candidate)socket.emit("webrtc-ice",e.candidate);};
    // Server selects exactly one offerer for each matched pair.
    if(initiator){
      const offer=await pc.createOffer();await pc.setLocalDescription(offer);socket.emit("webrtc-offer",offer);
    }
  }catch(err){status("Camera/microphone unavailable. Allow permissions or switch to text chat.");}
}
socket.on("webrtc-offer",async offer=>{
  if(!pc) await startVideo(false);
  if(pc){await pc.setRemoteDescription(offer);const answer=await pc.createAnswer();await pc.setLocalDescription(answer);socket.emit("webrtc-answer",answer);}
});
socket.on("webrtc-answer",answer=>pc?.setRemoteDescription(answer));
socket.on("webrtc-ice",candidate=>pc?.addIceCandidate(candidate).catch(()=>{}));
function stopMedia(){if(pc){pc.close();pc=null;}if(localStream){localStream.getTracks().forEach(t=>t.stop());localStream=null;}clearVideos();}
window.addEventListener("beforeunload",()=>{socket.emit("leave-chat");stopMedia();});
