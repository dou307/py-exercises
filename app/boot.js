const entry=document.createElement('script');
if(location.protocol==='file:') entry.src='offline.js';
else { entry.type='module'; entry.src='main.js' }
document.head.append(entry);
