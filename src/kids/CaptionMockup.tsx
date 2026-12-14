import React from 'react';
import {AbsoluteFill, Composition, OffthreadVideo, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import '../fonts';
import words from './caption-mockup-words.json';

// Match src/dogwalk/DogWalkCPI.tsx: Archivo 800, balanced phrase pages,
// cream words and a word-timed highlight, dark outline, bottom at y=1430.
// This mockup substitutes blue for the existing chart-theme highlight.
type Word={text:string;start:number;end:number};
const pages:{words:Word[];start:number;end:number}[]=[];
let cur:Word[]=[];
const flush=()=>{if(cur.length)pages.push({words:cur,start:cur[0].start,end:cur[cur.length-1].end});cur=[];};
for(const w of words){
 const prev=cur[cur.length-1];
 const length=cur.map(q=>q.text).join(' ').length;
 if(cur.length&&(length+w.text.length+1>30||(prev&&/[.?!]$/.test(prev.text))||(prev&&w.start-prev.end>.6)||(w.start>=9&&prev.start<9)))flush();
 cur.push(w);
}
flush();
// Avoid a lonely final word such as "kid?" or "children.". Allow a short
// two-line phrase instead of flashing a one-word page.
for(let i=1;i<pages.length;i++){
 const p=pages[i],prev=pages[i-1];
 if(p.words.length===1&&p.start-prev.end<.6&&p.start!==9&&[...prev.words,...p.words].map(w=>w.text).join(' ').length<=40){
  prev.words.push(...p.words);prev.end=p.end;pages.splice(i,1);i--;
 }
}
const Mockup:React.FC=()=>{
 const t=useCurrentFrame()/30;const chart=t>=9;
 const pi=pages.findIndex((p,i)=>t>=p.start-.04&&t<Math.min(p.end+.3,pages[i+1]?.start??18));
 const p=pages[pi];
 return <AbsoluteFill style={{background:'#191510'}}>
  <AbsoluteFill style={{transform:chart?'scale(.9)':undefined,transformOrigin:'center top'}}>
   <OffthreadVideo src={staticFile('kids-caption-mockup/background.mp4')} style={{width:1080,height:1920}}/>
  </AbsoluteFill>
  {/* Opening title occupies the normal caption band. Let it carry the hook. */}
  {t>=3&&p&&<div style={{position:'absolute',left:88,width:812,bottom:490,textAlign:'center'}}>
   <div style={{fontFamily:'Archivo, sans-serif',fontWeight:800,fontSize:chart?54:62,lineHeight:1.18,color:'#f8f2e5',WebkitTextStroke:'10px #191510',paintOrder:'stroke fill',textShadow:'0 4px 18px rgba(0,0,0,.45)',textWrap:'balance'}}>
    {p.words.map((w,i)=>{const active=t>=w.start&&t<(p.words[i+1]?.start??w.end+.25);return <React.Fragment key={i}><span style={{color:active?'#51b5ff':'#f8f2e5'}}>{w.text}</span>{' '}</React.Fragment>;})}
   </div>
  </div>}
 </AbsoluteFill>;
};
registerRoot(()=> <Composition id="KidsCaptionMockup" component={Mockup} width={1080} height={1920} fps={30} durationInFrames={540}/>);
