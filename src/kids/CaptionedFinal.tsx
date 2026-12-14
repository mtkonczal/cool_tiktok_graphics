import React from 'react';
import {AbsoluteFill, Composition, OffthreadVideo, interpolate, registerRoot, spring, staticFile, useCurrentFrame} from 'remotion';
import '../fonts';
import pages from './final-caption-pages.json';

const BG='#191510',INK='#f8f2e5',BLUE='#51b5ff';
// Preserve all 5026 picture frames and the existing scene boundaries.
const chartAt=(f:number)=>(f>=1414&&f<1810)||(f>=2538&&f<2988);

const CompactOpeningTitle:React.FC<{frame:number}>=({frame})=>{
 const fade=interpolate(frame,[0,8],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
 const rise=spring({frame:frame-11,fps:30,config:{damping:11,mass:.7,stiffness:220}});
 return <div style={{position:'absolute',top:981,left:0,width:1080,height:480,background:BG}}>
  {/* Cover the baked-in title and restack its approved wording within the
      same banner. The lower section is now reserved for first-word captions. */}
  <div style={{position:'absolute',left:88,top:24,fontFamily:'Archivo, sans-serif',fontSize:44,lineHeight:1.2,fontWeight:700,color:INK,opacity:fade,whiteSpace:'nowrap'}}>The ultimate 1% status symbol?</div>
  <div style={{position:'absolute',left:88,top:91,display:'flex',alignItems:'baseline',fontFamily:'Playfair Display, Georgia, serif',fontWeight:800,fontSize:112,lineHeight:1,letterSpacing:'-.02em',whiteSpace:'nowrap'}}>
   <span style={{color:INK,opacity:fade,marginRight:20}}>A</span>
   <span style={{display:'inline-block',overflow:'hidden',paddingTop:40,marginTop:-40}}><span style={{display:'inline-block',color:'#ff6b35',transform:`translateY(${(1-rise)*134}px) scale(${.85+.15*rise})`,transformOrigin:'bottom left'}}>THIRD</span></span>
   <span style={{color:'#f5d472',opacity:fade,marginLeft:20}}>KID</span>
  </div>
 </div>;
};
export const KidsCaptionedFinal:React.FC=()=>{
 const frame=useCurrentFrame(),t=frame/30,chart=chartAt(frame);
 const pi=pages.findIndex((p,i)=>t>=p.start-.04&&t<Math.min(p.end+.3,pages[i+1]?.start??5026/30));
 const page=pages[pi];
 return <AbsoluteFill style={{background:BG}}>
  <AbsoluteFill style={{transform:chart?'scale(.9)':undefined,transformOrigin:'center top'}}>
   <OffthreadVideo muted src={staticFile('kids-final/footage.mov')} style={{width:1080,height:1920}}/>
  </AbsoluteFill>
  {frame<90&&<CompactOpeningTitle frame={frame}/>}
  {page&&<div data-caption-page={pi} style={{position:'absolute',left:88,width:812,bottom:490,textAlign:'center'}}>
   <div style={{fontFamily:'Archivo, sans-serif',fontWeight:800,fontSize:chart?54:62,lineHeight:1.18,color:INK,WebkitTextStroke:`10px ${BG}`,paintOrder:'stroke fill',textShadow:'0 4px 18px rgba(0,0,0,.45)',textWrap:'balance'}}>
    {page.words.map((w,i)=>{const active=t>=w.start&&t<(page.words[i+1]?.start??w.end+.25);return <React.Fragment key={i}><span data-word={w.text} style={{color:active?BLUE:INK}}>{w.text}</span>{' '}</React.Fragment>;})}
   </div>
  </div>}
 </AbsoluteFill>;
};
registerRoot(()=> <Composition id="KidsCaptionedFinal" component={KidsCaptionedFinal} width={1080} height={1920} fps={30} durationInFrames={5026}/>);
