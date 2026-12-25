if(location.protocol==='file:'){
  const entry=document.createElement('script');
  entry.src='offline.js?v=20261225-1';
  document.head.append(entry);
}else import('./main.js');
