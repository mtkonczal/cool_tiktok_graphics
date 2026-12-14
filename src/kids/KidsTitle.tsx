import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import '../fonts';
import {ACCENT, BG, BUTTER_YELLOW, HEADLINE_TEXT} from '../cardPalette';

// Nobel-style 1080x480 banner. The approved wording is exactly two lines;
// this dedicated version leaves the older Nobel banner unchanged.
export const KidsTitle:React.FC=()=>{
 const frame=useCurrentFrame();const {fps}=useVideoConfig();
 const rise=spring({frame:frame-Math.round(fps*.35),fps,config:{damping:11,mass:.7,stiffness:220}});
 const fade=interpolate(frame,[0,8],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
 const serif:React.CSSProperties={fontFamily:'Playfair Display, Georgia, serif',fontWeight:800,fontSize:134,lineHeight:1,letterSpacing:'-0.02em',whiteSpace:'nowrap'};
 return <AbsoluteFill style={{backgroundColor:BG}}>
  <div style={{position:'absolute',left:72,right:72,top:0,height:480,display:'flex',flexDirection:'column',justifyContent:'center'}}>
   <div style={{fontFamily:'Archivo, sans-serif',fontWeight:700,fontSize:52,lineHeight:1.2,color:HEADLINE_TEXT,opacity:fade,whiteSpace:'nowrap',marginBottom:18}}>The ultimate 1% status symbol?</div>
   <div style={{...serif,display:'flex',alignItems:'baseline'}}>
    <span style={{color:HEADLINE_TEXT,opacity:fade,marginRight:24}}>A</span>
    <span style={{display:'inline-block',overflow:'hidden',paddingTop:48,marginTop:-48}}>
     <span style={{display:'inline-block',color:ACCENT,transform:`translateY(${(1-rise)*160}px) scale(${.85+.15*rise})`,transformOrigin:'bottom left'}}>THIRD</span>
    </span>
    <span style={{color:BUTTER_YELLOW,opacity:fade,marginLeft:24}}>KID</span>
   </div>
  </div>
 </AbsoluteFill>;
};
