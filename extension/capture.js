const webext = globalThis.browser ?? chrome;
webext.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    webext.contextMenus.create({ id:'image', title:'Salvar imagem no Go Beyond', contexts:['image'], documentUrlPatterns:['http://*/*','https://*/*'] });
    webext.contextMenus.create({ id:'page', title:'Capturar no Go Beyond', contexts:['page'], documentUrlPatterns:['http://*/*','https://*/*'] });
  });
});

webext.action.onClicked.addListener(tab => void capture(tab));
webext.contextMenus.onClicked.addListener((info,tab) => void capture(tab, info.menuItemId==='image' ? info : null));

// Isolated world, invoked only by the user's image menu action.
function imageOnPage(src) {
  const images = [...document.images].filter(img=>img.currentSrc===src || img.src===src);
  const image = images.find(img=> {
    const r=img.getBoundingClientRect();
    return r.bottom>0 && r.right>0 && r.top<innerHeight && r.left<innerWidth;
  });
  if (!image?.naturalWidth) return null;
  const r=image.getBoundingClientRect();
  const rect=[Math.max(0,r.left)/innerWidth, Math.max(0,r.top)/innerHeight,
    Math.min(innerWidth,r.right)/innerWidth, Math.min(innerHeight,r.bottom)/innerHeight];
  try {
    const canvas=document.createElement('canvas');
    if (image.naturalWidth*image.naturalHeight > 16000000) return {rect};
    canvas.width=image.naturalWidth; canvas.height=image.naturalHeight;
    canvas.getContext('2d').drawImage(image,0,0);
    const data=canvas.toDataURL();
    return { data: data.length<4400000 && data.startsWith('data:image/png;') ? data : null,rect };
  } catch { return {rect}; } // Cross-site image: use a visible crop instead.
}

async function capture(tab, info=null) {
  const key = crypto.randomUUID();
  try {
    if (!tab?.active || !/^https?:\/\//.test(tab.url)) throw Error('Abra uma página HTTP ou HTTPS para capturar.');
    const url = new URL(tab.url);
    url.username = url.password = url.hash = '';
    for (const k of [...url.searchParams.keys()]) {
      if (/token|auth|password|secret|session|signature|^code$|^key$|^utm_|^gclid$|^fbclid$/i.test(k)) url.searchParams.delete(k);
    }
    let data, rect, hint;
    if (info && !info.frameId) {
      const [entry]=await webext.scripting.executeScript({target:{tabId:tab.id},func:imageOnPage,args:[info.srcUrl]}).catch(()=>[]);
      data=entry?.result?.data; rect=entry?.result?.rect;
    }
    if (!data) {
      const check = async () => {
        const [current]=await webext.tabs.query({active:true, windowId:tab.windowId});
        if (current?.id!==tab.id || current.url!==tab.url) throw Error('A aba mudou. Capture novamente.');
      };
      await check();
      data=await webext.tabs.captureVisibleTab(tab.windowId,{format:'png'});
      if (data.length>4400000) {
        await new Promise(resolve=>setTimeout(resolve,650));
        await check();
        data=await webext.tabs.captureVisibleTab(tab.windowId,{format:'jpeg',quality:90});
      }
      await check();
      if (info) hint = rect ? 'Recorte da parte visível da imagem. Confira os limites.' : 'Não consegui isolar a imagem. Arraste para recortar a parte desejada.';
    } else rect=null;
    await webext.storage.session.set({[key]:{data,rect,hint,source:url.href.length<=2048?url.href:'',title:tab.title?.slice(0,160)}});
  } catch(error) {
    await webext.storage.session.set({[key]:{error:error.message || 'Não foi possível capturar esta página.'}});
  }
  await webext.tabs.create({url:webext.runtime.getURL('review.html#'+key)});
}
