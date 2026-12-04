(()=>{
"use strict";
const $=s=>document.querySelector(s);
const API="https://studio-mahart-api.superjavad14.workers.dev";
const TOKEN_KEY="studioMahartAdminSession";
const root=new URL("../",document.currentScript.src);
let videos=[],savedVideos=[],editing=null,dirty=false;
const fa=n=>new Intl.NumberFormat("fa-IR").format(n);
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const token=()=>sessionStorage.getItem(TOKEN_KEY)||"";
function status(message,error=false){const el=$("#admin-status");if(el){el.textContent=message;el.style.color=error?"#b42318":""}}
function loginStatus(message,error=false){const el=$("#admin-login-status");if(el){el.textContent=message;el.style.color=error?"#b42318":""}}
async function api(path,options={}){
  const headers={"Content-Type":"application/json",...(options.headers||{})};
  if(token())headers.Authorization="Bearer "+token();
  const response=await fetch(API+path,{...options,headers,cache:"no-store"});
  let data={};try{data=await response.json()}catch{}
  if(response.status===401){sessionStorage.removeItem(TOKEN_KEY);showLogin();throw new Error(data.error||"نشست پایان یافته است؛ دوباره وارد شو.")}
  if(!response.ok)throw new Error(data.error||"درخواست ناموفق بود.");
  return data;
}
function clone(items){return items.map(v=>({...v,tags:Array.isArray(v.tags)?[...v.tags]:[]}))}
function markDirty(){dirty=JSON.stringify(videos)!==JSON.stringify(savedVideos);updateCommitButton()}
function updateCommitButton(){
  const b=$("#commit-changes");if(!b)return;
  b.disabled=!dirty;
  b.textContent=dirty?"ثبت نهایی تغییرات":"تغییری برای ثبت وجود ندارد";
}
function showLogin(){
  $("#admin-login").hidden=false;$("#admin-login").style.display="";
  $("#admin-main").style.display="none";$("#admin-logout").hidden=true;
}
function showPanel(){
  $("#admin-login").hidden=true;$("#admin-login").style.display="none";
  $("#admin-main").style.display="";$("#admin-logout").hidden=false;
}
async function loadVideos(){
  const data=await api("/api/videos");
  videos=Array.isArray(data.videos)?data.videos:[];
  savedVideos=clone(videos);dirty=false;draw();
  status("اطلاعات از مخزن GitHub بارگذاری شد.");
}
function draw(){
  $("#admin-total").textContent=fa(videos.length);
  $("#admin-video-list").innerHTML=videos.length?videos.map(v=>'<article class="admin-video-row"><div><b>'+safe(v.title)+'</b><small>'+safe(v.teacher||"مدرس ثبت نشده")+' · '+safe(v.category||"بدون دسته")+'</small></div><div class="admin-row-actions"><button type="button" data-edit="'+safe(v.id)+'">ویرایش</button><button type="button" class="danger" data-delete="'+safe(v.id)+'">حذف موقت</button></div></article>').join(""):'<p class="muted-small">هنوز ویدیویی در فهرست موقت وجود ندارد.</p>';
  updateCommitButton();
}
async function commitChanges(){
  if(!dirty){status("تغییری برای ثبت نهایی وجود ندارد.");return}
  const button=$("#commit-changes");button.disabled=true;button.textContent="در حال ثبت نهایی...";
  try{
    await api("/api/videos",{method:"PUT",body:JSON.stringify({videos})});
    savedVideos=clone(videos);dirty=false;draw();
    status("ثبت نهایی موفق بود؛ فایل data/videos.json در GitHub به‌روزرسانی شد.");
  }catch(e){status("ثبت نهایی انجام نشد: "+e.message,true)}
  finally{updateCommitButton()}
}
function reset(){
  $("#video-form").reset();editing=null;
  $("#form-heading").textContent="افزودن ویدیوی تازه";
  $("#save-video").textContent="افزودن به فهرست موقت";
  $("#cancel-edit").hidden=true;
}
$("#admin-login-form").addEventListener("submit",async e=>{
  e.preventDefault();
  const button=$("#admin-login-submit");button.disabled=true;loginStatus("در حال بررسی رمز...");
  try{
    const response=await fetch(API+"/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:$("#admin-password").value}),cache:"no-store"});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"ورود ناموفق بود.");
    sessionStorage.setItem(TOKEN_KEY,data.token);$("#admin-password").value="";
    showPanel();await loadVideos();loginStatus("");
  }catch(e){showLogin();loginStatus(e.message,true)}
  finally{button.disabled=false}
});
$("#admin-video-list").addEventListener("click",e=>{
  const edit=e.target.closest("[data-edit]"),del=e.target.closest("[data-delete]");
  if(edit){
    const v=videos.find(x=>String(x.id)===String(edit.dataset.edit));if(!v)return;
    editing=String(v.id);
    $("#field-title").value=v.title||"";$("#field-description").value=v.description||"";
    $("#field-teacher").value=v.teacher||"";$("#field-category").value=v.category||"";
    $("#field-duration").value=Number(v.duration)||0;$("#field-date").value=v.date||"";
    $("#field-thumbnail").value=v.thumbnail||"";$("#field-video-url").value=v.videoUrl||"";
    $("#field-tags").value=(v.tags||[]).join("، ");$("#field-orientation").value=v.orientation||"auto";
    $("#form-heading").textContent="ویرایش ویدیو (موقت)";
    $("#save-video").textContent="ثبت ویرایش در فهرست موقت";
    $("#cancel-edit").hidden=false;scrollTo({top:0,behavior:"smooth"});
  }
  if(del){
    const v=videos.find(x=>String(x.id)===String(del.dataset.delete));
    if(!v||!confirm("ویدیوی «"+v.title+"» از فهرست موقت حذف شود؟ برای اعمال در سایت، بعداً «ثبت نهایی تغییرات» را بزن."))return;
    videos=videos.filter(x=>String(x.id)!==String(v.id));
    if(editing===String(v.id))reset();
    markDirty();draw();status("ویدیو از فهرست موقت حذف شد؛ هنوز در GitHub تغییری ایجاد نشده است.");
  }
});
$("#video-form").addEventListener("submit",e=>{
  e.preventDefault();
  const title=$("#field-title").value.trim();if(!title)return;
  const id=editing||("video-"+crypto.randomUUID());
  const video={
    id,title,description:$("#field-description").value.trim(),
    teacher:$("#field-teacher").value.trim(),category:$("#field-category").value.trim()||"عمومی",
    duration:Math.max(0,Number($("#field-duration").value)||0),
    date:$("#field-date").value||new Date().toISOString().slice(0,10),
    thumbnail:$("#field-thumbnail").value.trim(),videoUrl:$("#field-video-url").value.trim(),
    tags:$("#field-tags").value.split(/[،,]/).map(x=>x.trim()).filter(Boolean),
    orientation:$("#field-orientation").value
  };
  const index=videos.findIndex(x=>String(x.id)===String(id));
  if(index>=0)videos[index]=video;else videos.unshift(video);
  markDirty();draw();status(editing?"ویرایش در فهرست موقت ثبت شد.":"ویدیو به فهرست موقت افزوده شد.");
  reset();
});
$("#commit-changes").addEventListener("click",commitChanges);
$("#cancel-edit").addEventListener("click",reset);
$("#export-json").addEventListener("click",()=>{
  const blob=new Blob([JSON.stringify({videos},null,2)+"\n"],{type:"application/json;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="videos.json";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
});
$("#admin-logout").addEventListener("click",()=>{
  if(dirty&&!confirm("تغییرات ثبت‌نشده از بین می‌روند. از پنل خارج می‌شوی؟"))return;
  sessionStorage.removeItem(TOKEN_KEY);videos=[];savedVideos=[];reset();showLogin();location.replace(root.href+"control-room/");
});
if(token()){showPanel();loadVideos().catch(e=>{showLogin();loginStatus(e.message,true)})}
else showLogin();
})();