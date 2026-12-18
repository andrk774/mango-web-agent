'use strict';
// The panel requests only counters, locally, from the current YouTube tab.
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(sender.id!==chrome.runtime.id||message?.type!=='playback')return;
  const video=document.querySelector('#movie_player video, ytd-reel-video-renderer[is-active] video');
  if(!video){reply({youtube:true});return}
  reply({youtube:true,playing:!video.paused&&!video.ended,ended:video.ended,
    time:video.currentTime,frames:video.getVideoPlaybackQuality().totalVideoFrames});
});
