if("serviceWorker" in navigator){
  navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"}).catch(()=>console.warn("Offline mode unavailable"));
}