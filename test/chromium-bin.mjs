import {statSync} from 'node:fs';
import {win32} from 'node:path';

const regularFile=path=>{
 try{return statSync(path,{throwIfNoEntry:false})?.isFile()===true;}
 catch{return false;}
};

// Stable-channel installs only. Keep the explicit override and the existing
// Linux PATH behavior. The smoke run always supplies a new temporary profile.
export function chromiumBin({platform=process.platform,env=process.env,isFile=regularFile}={}){
 if(typeof env.CHROME_BIN==='string'&&env.CHROME_BIN.trim())return env.CHROME_BIN;
 let paths=[];
 if(platform==='win32'){
  const roots=[env.LOCALAPPDATA,env.ProgramFiles||env.PROGRAMFILES,env['ProgramFiles(x86)']||env['PROGRAMFILES(X86)']]
   .filter(p=>typeof p==='string'&&win32.isAbsolute(p));
  paths=['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe']
   .flatMap(binary=>roots.map(root=>win32.join(root,binary)));
 }else if(platform==='darwin'){
  paths=[
   '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
   '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
   '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ];
 }
 return paths.find(isFile)||'chromium';
}
