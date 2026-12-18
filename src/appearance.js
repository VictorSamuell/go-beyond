import { icon } from './icons.js';
import './appearance.css';

export function appearance() {
  const root = document.documentElement;
  const theme = document.querySelector('#theme-toggle');
  const menu = document.querySelector('#menu-toggle');
  const narrow = matchMedia('(max-width: 760px)');
  const read = key => {try {return localStorage.getItem('gb-'+key)==='1';} catch {return false;}};
  const save = (key,value) => {try {localStorage.setItem('gb-'+key,value?'1':'0');} catch { /* session only */ }};
  function applyTheme(dark) {
    root.classList.toggle('dark',dark);
    theme.setAttribute('aria-pressed',String(dark));
    theme.innerHTML=icon(dark?'sun':'moon');
    theme.title=dark?'Usar tema claro':'Usar tema escuro';
    document.querySelector('meta[name=theme-color]').content=dark?'#0d1325':'#635bff';
  }
  const key=()=>narrow.matches?'mobile-menu':'rail';
  function collapse(value) {
    root.classList.toggle('compact-menu',value);
    menu.setAttribute('aria-expanded',String(!value));
    menu.title=value?'Expandir menu':'Recolher menu';
    menu.setAttribute('aria-label',menu.title);
  }
  applyTheme(read('dark'));
  collapse(read(key()));
  narrow.onchange=()=>collapse(read(key()));
  theme.onclick=()=>{
    const dark=!root.classList.contains('dark');
    applyTheme(dark);
    save('dark',dark);
  };
  menu.onclick=()=>{
    const value=!root.classList.contains('compact-menu');
    collapse(value);
    save(key(),value);
  };
}
