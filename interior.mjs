// The interior is deliberately isolated from the decoder's state and controls.
(()=>{
  const interiorRoot=document.querySelector('.lab-interior');
  if(!interiorRoot)return;
  const viewer=interiorRoot.querySelector('#interior-lightbox');
  if(!viewer)return;
  const groups={
    team:[...interiorRoot.querySelectorAll('[data-viewer="team"]')],
    media:[...interiorRoot.querySelectorAll('[data-viewer="media"]')],
  };
  const photo=viewer.querySelector('.interior-viewer-image');
  const caption=viewer.querySelector('#interior-viewer-title');
  const count=viewer.querySelector('.interior-viewer-count');
  const failure=viewer.querySelector('.interior-viewer-error');
  const previous=viewer.querySelector('[data-viewer-step="-1"]');
  const next=viewer.querySelector('[data-viewer-step="1"]');
  const cropProperties=['--crop-scale','--crop-x','--crop-y'];
  const interiorAsset=path=>globalThis.LAB_ASSETS?.[path]||path;
  let activeGroup='media',selected=0,opener=null,oldOverflow='',oldRootOverflow='',request=0;

  function showImage(index){
    const items=groups[activeGroup];
    if(index<0||index>=items.length)return;
    selected=index;
    const item=items[index];
    const label=item.dataset.caption||item.querySelector('img')?.alt||'Изображение';
    const source=interiorAsset(item.dataset.full);
    const thisRequest=++request;
    viewer.dataset.kind=activeGroup;
    for(const property of cropProperties){
      const value=activeGroup==='team'?item.style.getPropertyValue(property):'';
      if(value)viewer.style.setProperty(property,value);
      else viewer.style.removeProperty(property);
    }
    caption.textContent=label;
    count.textContent=`${index+1} / ${items.length}`;
    const focusedControl=document.activeElement;
    previous.disabled=index===0;
    next.disabled=index===items.length-1;
    if(viewer.open&&focusedControl===next&&next.disabled&&!previous.disabled)previous.focus({preventScroll:true});
    else if(viewer.open&&focusedControl===previous&&previous.disabled&&!next.disabled)next.focus({preventScroll:true});
    failure.hidden=true;
    viewer.setAttribute('aria-busy','true');
    photo.alt=label;
    photo.onload=()=>{if(thisRequest===request)viewer.removeAttribute('aria-busy');};
    photo.onerror=()=>{if(thisRequest===request){viewer.removeAttribute('aria-busy');failure.hidden=false;}};
    photo.src=source;
    if(photo.complete&&photo.naturalWidth)viewer.removeAttribute('aria-busy');
  }

  for(const [kind,items] of Object.entries(groups)){
    items.forEach((button,index)=>button.addEventListener('click',()=>{
      opener=button;
      activeGroup=kind;
      showImage(index);
      if(!viewer.open){
        oldOverflow=document.body.style.overflow;
        oldRootOverflow=document.documentElement.style.overflow;
        document.body.style.overflow='hidden';
        document.documentElement.style.overflow='hidden';
        viewer.showModal();
      }
    }));
  }
  previous.addEventListener('click',()=>showImage(selected-1));
  next.addEventListener('click',()=>showImage(selected+1));
  viewer.addEventListener('keydown',event=>{
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();
      event.stopPropagation();
      showImage(selected+(event.key==='ArrowLeft'?-1:1));
    }
  });
  viewer.addEventListener('click',event=>{
    if(event.target!==viewer)return;
    const bounds=viewer.getBoundingClientRect();
    if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)viewer.close();
  });
  viewer.addEventListener('close',()=>{
    request++;
    viewer.removeAttribute('aria-busy');
    document.body.style.overflow=oldOverflow;
    document.documentElement.style.overflow=oldRootOverflow;
    opener?.focus({preventScroll:true});
  });
})();
