import {performance} from 'node:perf_hooks';

// A shell such as MyDockFinder forwards the click from its own list, while
// getBounds() still describes Explorer's icon (sometimes an empty rectangle).
export function trayAnchor(bounds,cursor){
  const native=bounds.width>0&&bounds.height>0&&
    cursor.x>=bounds.x&&cursor.x<bounds.x+bounds.width&&
    cursor.y>=bounds.y&&cursor.y<bounds.y+bounds.height;
  return native?{x:bounds.x+Math.floor(bounds.width/2),y:bounds.y,forwarded:false}
    :{...cursor,forwarded:true};
}

export function createTrayPopup({win,place,now=()=>performance.now()}){
  let settling=null,dragging=false,ignoreUntil=0;
  function reset(){
    clearTimeout(settling);
    settling=null;
    dragging=false;
    ignoreUntil=0;
  }
  win.on('hide',reset);
  win.on('closed',reset);
  win.on('blur',()=>{
    if(!dragging&&!settling)win.hide();
  });
  return {
    toggle(anchor){
      if(win.isVisible()){
        if(now()>=ignoreUntil)win.hide();
        return;
      }
      place(anchor);
      if(anchor.forwarded){
        // Let the forwarding menu return focus to the previous app. Retry
        // once, including when Windows denied initial activation entirely.
        ignoreUntil=now()+150;
        settling=setTimeout(()=>{
          // Activation can itself be followed by another shell blur.
          settling=setTimeout(()=>{settling=null;},150);
          if(win.isVisible()&&!win.isFocused()&&!dragging)win.focus();
        },350);
      }
      win.show();
      win.focus();
    },
    interaction(active){
      dragging=active;
      if(!active&&!settling&&!win.isFocused())win.hide();
    }
  };
}
