(() => {
  "use strict";

  const {pages:pageDescriptions,chapters}=window.QingheTextbookPages;
  const firstPage=1;
  const spreadCount=pageDescriptions.length/2;
  const pathToPage=number=>`assets/textbook/math/math-${String(number).padStart(3,"0")}.png`;
  function pageHTML(number, copy = false) {
    const source=pathToPage(number);
    const image=`<img src="${source}" width="1010" height="1307"
      alt="第 ${number} 页，${pageDescriptions[number-firstPage]}" draggable="false">`;
    return copy?image:`<a href="${source}" target="_blank" rel="noopener"
      title="打开原图查看第 ${number} 页">${image}</a>`;
  }
  window.createQingheTextbook = (T,scene,frame,controls) => {
    const modal = document.getElementById("textbook");
    const prompt = document.getElementById("open-textbook");
    const left = document.getElementById("textbook-left");
    const right = document.getElementById("textbook-right");
    const turn = document.getElementById("textbook-turn");
    const prev = document.getElementById("textbook-prev");
    const next = document.getElementById("textbook-next");
    const close = document.getElementById("textbook-close");
    const jump = document.getElementById("textbook-chapter");
    for (const {title,page} of chapters) jump.add(new Option(title,String(page)));
    let index=0, animation;

    const origin = new T.Vector3(...frame.origin);
    const across = new T.Vector3(...frame.right).sub(origin);
    const depth = new T.Vector3(...frame.depth).sub(origin);
    const position = (x,y,height) => origin.clone().addScaledVector(across,x).addScaledVector(depth,y).add(new T.Vector3(0,height,0));
    const desk = position(.21,39.51,.834);
    const approach = position(-1.12,38.95,0);
    const face = position(.21,39.51,0);
    const prop = new T.Group();
    const paint = document.createElement("canvas");
    paint.width=128;
    paint.height=160;
    const ink=paint.getContext("2d");
    ink.fillStyle="#294f66"; ink.fillRect(0,0,128,160);
    ink.fillStyle="#dfc685"; ink.fillRect(10,12,108,3); ink.fillRect(10,145,108,2);
    ink.font="bold 37px sans-serif"; ink.textAlign="center"; ink.fillText("数学",64,69);
    ink.font="14px sans-serif"; ink.fillText("七年级",64,103);
    const texture=new T.CanvasTexture(paint);
    texture.encoding=T.sRGBEncoding;
    const cover=new T.MeshStandardMaterial({color:0x294f66,roughness:.88});
    const paper=new T.MeshStandardMaterial({color:0xcfc0a1,roughness:1});
    const top=new T.MeshStandardMaterial({map:texture,roughness:.85});
    const mesh=new T.Mesh(new T.BoxGeometry(.169,.032,.217),[paper,cover,top,cover,paper,paper]);
    prop.add(mesh); prop.position.copy(desk);
    prop.rotation.y=Math.atan2(-across.z,across.x)+.09;
    scene.add(prop);

    function render() {
      const page=firstPage+index*2;
      left.innerHTML=pageHTML(page);
      right.innerHTML=pageHTML(page+1);
      document.getElementById("textbook-count").textContent=`第 ${page}–${page+1} 页`;
      prev.disabled=index===0;
      next.disabled=index===spreadCount-1;
      jump.value=String(chapters.filter(chapter=>chapter.page<=page).at(-1)?.page ?? 1);
      if (!next.disabled) {
        for (const number of [page+2,page+3]) {
          const upcoming=new Image();
          upcoming.src=pathToPage(number);
        }
      }
    }
    async function flip(delta) {
      const target=index+delta;
      if (animation || target<0 || target>=spreadCount) return;
      const forward=delta>0;
      const source=forward?1:0, dest=1-source;
      turn.dataset.direction=forward?"next":"prev";
      turn.children[0].innerHTML=pageHTML(firstPage+index*2+source,true);
      turn.children[1].innerHTML=pageHTML(firstPage+target*2+dest,true);
      (forward?right:left).innerHTML=pageHTML(firstPage+target*2+source);
      turn.hidden=false;
      const flipAnimation=turn.animate([{transform:"rotateY(0deg)"},{transform:`rotateY(${forward?-180:180}deg)`}],
        {duration:matchMedia("(prefers-reduced-motion: reduce)").matches?1:460,easing:"ease-in-out"});
      animation=flipAnimation;
      try { await flipAnimation.finished; } catch { return; }
      index=target;
      animation=null;
      turn.hidden=true;
      render();
      if (document.activeElement===document.body || document.activeElement?.disabled) {
        (delta>0&&!next.disabled?next:!prev.disabled?prev:close).focus();
      }
    }

    const open = () => {
      if (prompt.hidden || modal.open) return false;
      controls.clear();
      render();
      modal.showModal();
      close.focus();
      return true;
    };
    jump.onchange=()=>{
      animation?.cancel();
      animation=null;
      turn.hidden=true;
      index=Math.floor((Number(jump.value)-firstPage)/2);
      render();
    };
    prev.onclick=()=>flip(-1);
    next.onclick=()=>flip(1);
    close.onclick=()=>modal.close();
    modal.addEventListener("close",()=>{
      animation?.cancel();
      animation=null;
      turn.hidden=true;
      controls.clear();
      if (!prompt.hidden) prompt.focus();
    });
    prompt.onclick=open;
    return {
      place:{name:"四班教室",position:approach.toArray(),aim:face.toArray()},
      open,
      update(actor,available) {
        const p=actor.group.position;
        prompt.hidden=!available || Math.abs(p.y-face.y)>.38 || Math.hypot(p.x-face.x,p.z-face.z)>1.75;
      },
      handleKey(event) {
        if (!modal.open) return false;
        if (event.target!==jump && (event.code==="ArrowLeft" || event.code==="ArrowRight")) {
          event.preventDefault();
          if (!event.repeat) flip(event.code==="ArrowLeft"?-1:1);
        }
        return true;
      }
    };
  };
})();
