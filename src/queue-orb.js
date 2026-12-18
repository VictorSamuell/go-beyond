// Only the two groups rotate. The filaments themselves are static SVG paths.
function threads(angle) {
  return Array.from({length:15},(_,i)=>
    `<ellipse rx="${4+i*4.25}" ry="64" transform="rotate(${angle+i*1.4})"/>`
  ).join('');
}
const droplets=Array.from({length:14},(_,i)=>
  `<use href="#gb-bead" transform="rotate(${i*360/14}) translate(${59+i%3*8} 0) scale(${0.2+i%4*.14})"/>`
).join('');

export const queueOrb = `
<div class="gb-art" aria-hidden="true">
      <div class="gb-halo"></div>
      <svg class="gb-sky" viewBox="-210 -91 420 182" fill="none">
        <defs>
            <linearGradient id="gb-glass" x1="0" y1="0" x2=".85" y2="1"><stop stop-color="#58faff"/><stop offset=".4" stop-color="#8fa1ff"/><stop offset=".75" stop-color="#9351fb"/><stop offset="1" stop-color="#ff94cb"/></linearGradient>
            <path id="gb-star" d="M0-13 3.5-4.3 13-4 5.5 2 8 11 0 6-8 11-5.5 2-13-4-3.5-4.3Z"/>
          <radialGradient id="gb-film" cx=".39" cy=".36" r=".68">
            <stop stop-color="#faffff" stop-opacity=".08"/><stop offset=".53" stop-color="#8dd6ff" stop-opacity=".13"/>
            <stop offset=".75" stop-color="#a05eff" stop-opacity=".22"/><stop offset=".89" stop-color="#50daff" stop-opacity=".4"/>
            <stop offset=".95" stop-color="#ffa9e1" stop-opacity=".57"/><stop offset="1" stop-color="#f5ffff" stop-opacity=".85"/>
          </radialGradient>
          <linearGradient id="gb-pearl" x1=".1" y1=".18" x2=".9" y2=".85"><stop stop-color="#fff"/><stop offset=".24" stop-color="#56eeff"/><stop offset=".5" stop-color="#8099ff"/><stop offset=".75" stop-color="#f6aaff"/><stop offset="1" stop-color="#fff8dc"/></linearGradient>
          <g id="gb-bead"><circle r="10" fill="url(#gb-film)" stroke="url(#gb-pearl)" stroke-width=".85"/><path d="M-7-3Q-5-7-1-8" stroke="#fff" stroke-linecap="round" stroke-width="1.5"/></g>
          <path id="gb-glint" d="M-7 0Q0 0 0-10Q0 0 7 0Q0 0 0 10Q0 0-7 0" fill="currentColor"/>
        </defs>
        <g stroke="currentColor" stroke-width=".55" opacity=".35">
          <ellipse rx="183" ry="35" transform="rotate(-11)" stroke-dasharray="2 5"/>
          <ellipse rx="153" ry="45" transform="rotate(13)" opacity=".6"/>
        </g>
        <g class="gb-float">
          <use href="#gb-bead" transform="translate(-141 -26) scale(.74)"/>
          <use href="#gb-bead" transform="translate(129 -31) scale(1.1)"/>
          <use href="#gb-bead" transform="translate(157 -47) scale(.4)"/>
          <use href="#gb-bead" transform="translate(-101 43) scale(1.25)"/>
          <use href="#gb-glint" transform="translate(99 37) scale(.65)"/>
          <use href="#gb-glint" transform="translate(-92 -49) scale(.8)"/>
        </g>
        <g class="gb-orb">
          <circle r="69" fill="url(#gb-film)" stroke="url(#gb-pearl)" stroke-width="1.6"/>
          <circle r="65.5" stroke="url(#gb-pearl)" stroke-width=".65"/>
          <g class="gb-spin" stroke="currentColor" stroke-width=".65">${threads(-24)}</g>
          <g class="gb-counter" stroke="url(#gb-pearl)" stroke-width=".75" opacity=".77">${threads(49)}</g>
          <path d="M-57-23Q-48-49-17-60" stroke="#fff" stroke-width="6" opacity=".84" stroke-linecap="round"/>
          <path d="M-50-26Q-43-41-30-47M19 60Q49 49 57 25" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
          <ellipse cx="-24" cy="-44" rx="5" ry="2.7" fill="#fff" transform="rotate(-23 -24 -44)"/>
          <g class="gb-core">
            <use href="#gb-star" transform="rotate(17) scale(1.6)" fill="currentColor"/>
            <use href="#gb-star" transform="rotate(17) scale(1.28)" fill="url(#gb-pearl)"/>
          </g>
          <path class="gb-rest" d="M-8-13V13M8-13V13" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
          <g class="gb-error" fill="currentColor">
            <rect x="-3" y="-17" width="6" height="21" rx="3"/>
            <circle cy="13" r="3.5"/>
          </g>
        </g>
        <g class="gb-burst">${droplets}</g>
        <g class="gb-check"><path d="M-20 1-6 15 22-15" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/></g>
      </svg>
    </div>`;

export const queueMark = `<svg viewBox="0 0 30 30" width="25" height="25" aria-hidden="true">
  <g stroke="url(#gb-glass)" fill="none" stroke-width="2"><circle cx="15" cy="15" r="12"/><ellipse cx="15" cy="15" rx="7" ry="12" transform="rotate(42 15 15)"/></g>
  <circle cx="9" cy="9" r="2" fill="#6addff"/>
</svg>`;

// A single soap bubble crosses the interface without catching pointer events.
export function beyond() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelector('.beyond-flight')?.remove();
  const bubble=document.createElement('span');
  bubble.className='foam beyond-flight';
  bubble.setAttribute('aria-hidden','true');
  document.body.append(bubble);
  bubble.onanimationend=bubble.onanimationcancel=()=>bubble.remove();
}
