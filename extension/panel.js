chrome.windows.getCurrent().then(current=>{
  chrome.runtime.onMessage.addListener((data,sender,respond)=>{
    if(sender.id!==chrome.runtime.id || data.windowId!==current.id)return;
    respond('ok');
    if(data.mode==='append'||data.mode==='compare'){transferSelection(data.selection,data.mode==='compare');return}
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

const transfer=document.createElement('section');
transfer.innerHTML='<h3>Docs and Word Online</h3><label>Paste the selection from your editor<textarea rows="4" id="officeText"></textarea></label><button id="addOffice">Append to draft</button><button id="compareOffice">Use as comparison</button><button id="copyOffice">Copy selected revision</button><p role="status" id="officeNote"></p>';
copyDraft.after(transfer);
const officeNote=s=>$('officeNote').textContent=s;
function transferSelection(source,asReference){
 const field=$(asReference?'r':'s');
 if(!source.trim())return officeNote('Copy a passage in Docs or Word and paste it here.');
 const next=field.value?field.value+'\n\n'+source:source;
 if(field.maxLength>0&&next.length>field.maxLength)return officeNote('Use a shorter selection.');
 field.value=next;field.dispatchEvent(new Event('input',{bubbles:true}));
 $('officeText').value='';officeNote(asReference?'Added to comparison text.':'Added to draft.');
}
$('addOffice').onclick=()=>transferSelection($('officeText').value,false);
$('compareOffice').onclick=()=>transferSelection($('officeText').value,true);
$('copyOffice').onclick=async()=>{
 const field=$('s'),s=field.value.slice(field.selectionStart,field.selectionEnd);
 if(!s)return officeNote('Select the revised passage in the draft first.');
 try{await navigator.clipboard.writeText(s);officeNote('Paste the revision into your editor.')}
 catch{field.focus();officeNote('Press Ctrl+C to copy the selected revision.')}
};
