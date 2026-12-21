chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true});
chrome.runtime.onInstalled.addListener(()=>{
  const documentUrlPatterns=['https://docs.google.com/document/*','https://*.officeapps.live.com/*','https://*.sharepoint.com/*','https://*.cloud.microsoft/*','https://onedrive.live.com/*'];
  for(const [id,title] of [['append','Append selection to draft'],['compare','Compare against selection']])
    chrome.contextMenus.create({id,title,contexts:['selection'],documentUrlPatterns});
  chrome.contextMenus.create({id:'clarity',title:'Check selection in Clarity',contexts:['selection']});
});
chrome.contextMenus.onClicked.addListener(async(info,tab)=>{
  if(!['clarity','append','compare'].includes(info.menuItemId)||!info.selectionText)return;
  await chrome.sidePanel.open({windowId:tab.windowId});
  for(let i=0;i<15;i++){
    try{
      const response=await chrome.runtime.sendMessage({windowId:tab.windowId,mode:info.menuItemId,selection:info.selectionText});
      if(response==='ok')break;
    }catch{}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
});
