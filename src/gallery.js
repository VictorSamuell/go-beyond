// Keep cards and object URLs alive across unrelated edits. Mount more rows
// as the reader approaches the end, with a keyboard-accessible fallback.
export function createGallery(grid, cardHtml) {
  const more=document.createElement('button');
  more.className='secondary';
  more.id='gallery-more';
  more.hidden=true;
  more.textContent='Mostrar mais prints';
  grid.after(more);
  const pageSize=32;
  const cards=new Map();
  let rows=[],limit=pageSize,view;
  function remove(id) {
    const {node,url}=cards.get(id);
    node.remove();
    if (url) URL.revokeObjectURL(url);
    cards.delete(id);
  }
  function clear() {
    for (const id of cards.keys()) remove(id);
    rows=[];
    more.hidden=true;
    limit=pageSize;
  }
  function draw() {
    if (!cards.size) grid.replaceChildren();
    const page=rows.slice(0,limit);
    const visible=new Set(page.map(item=>item.id));
    for (const [id,entry] of cards) {
      if (!visible.has(id)) remove(id);
    }
    const template=document.createElement('template');
    let cursor=grid.firstElementChild;
    for (const item of page) {
      let card=cards.get(item.id);
      if (card?.item!==item) {
        const url=item.thumbnail ? null : URL.createObjectURL(item.previewBlob || item.blob);
        template.innerHTML=cardHtml(item,url || item.thumbnail);
        const node=template.content.firstElementChild;
        if (card) {
          if (cursor===card.node) cursor=cursor.nextElementSibling;
          remove(item.id);
        }
        card={item,node,url};
        cards.set(item.id,card);
      }
      if (card.node!==cursor) grid.insertBefore(card.node,cursor);
      cursor=card.node.nextElementSibling;
    }
    more.hidden=page.length===rows.length;
  }
  more.onclick=()=>{limit+=pageSize;draw();};
  if ('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(entries=>{
      if (!more.hidden && entries.some(entry=>entry.isIntersecting)) more.click();
    },{rootMargin:'600px'});
    observer.observe(more);
  }
  return {clear,show(items,key) {
    if (view!==key) limit=pageSize;
    view=key;
    rows=items;
    draw();
  }};
}
