chrome.windows.getCurrent().then(current=>{
  chrome.runtime.onMessage.addListener((data,sender,respond)=>{
    if(sender.id!==chrome.runtime.id || data.windowId!==current.id)return;
    respond('ok');
    if(!$('s').value || confirm('Replace the current draft with this selection?')){
      $('clearHistory').click();
      $('s').value=data.selection;
      $('s').dispatchEvent(new Event('input'));
    }
  });
});

const copyDraft=document.createElement('button');
copyDraft.textContent='Copy draft to paste in Docs or Word';
copyDraft.onclick=async()=>{
  try{await navigator.clipboard.writeText($('s').value);$('draftStatus').textContent='Copied. Paste in your document when ready.'}
  catch{$('s').select();$('draftStatus').textContent='Press Ctrl+C to copy the selected draft.'}
};
$('download').after(copyDraft);
