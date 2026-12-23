if(location.protocol==='file:'){
  const entry=document.createElement('script');
  entry.src='offline.js?v=20261223-8';
  document.head.append(entry);
}else import('./main.js');
