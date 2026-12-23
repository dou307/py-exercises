if(location.protocol==='file:'){
  const entry=document.createElement('script');
  entry.src='offline.js?v=20261223-7';
  document.head.append(entry);
}else import('./main.js');
