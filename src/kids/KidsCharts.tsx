import React from 'react';
import {AbsoluteFill, Composition, interpolate, interpolateColors, registerRoot, useCurrentFrame, useVideoConfig} from 'remotion';
import '../fonts';
import {BUTTER_ON_ESPRESSO} from '../themes/butter_on_espresso';
import data from './data.json';
import {StockOwnership} from './StockOwnership';
import {KidsTitle} from './KidsTitle';

const C = BUTTER_ON_ESPRESSO.palettes.petrol;
const FONT = 'Archivo, sans-serif';
const SERIF = 'Playfair Display, Georgia, serif';
const L = 184, R = 864, T = 640, B = 1110;
const x = (i:number) => L+(R-L)*i/11;
// Fixed common percent scale. The line never rescales as a new period arrives.
const y = (p:number) => B-(p-30)/30*(B-T);
const ramp = (t:number,a:number,b:number) => interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
const path = (values:number[]) => values.map((v,i)=>`${i?'L':'M'}${x(i)},${y(v)}`).join(' ');
const band = data.bins.map((b,i)=>`${x(i)},${y(b.upper)}`).join(' ')+' '+
 [...data.bins].reverse().map((b,j)=>`${x(11-j)},${y(b.lower)}`).join(' ');

type Props={variant:'income'|'history'};
function Line({values,pos,color,id,opacity=1,dashed=false,ci=false,focusEndpoint=true}:{values:number[];pos:number;color:string;id:string;opacity?:number;dashed?:boolean;ci?:boolean;focusEndpoint?:boolean}) {
  const w=Math.max(0,Math.min(11,pos))*(R-L)/11;
  return <g opacity={opacity}>
    <defs><clipPath id={id}><rect x={L-17} y={T-30} width={pos<0?0:w+17} height={B-T+60}/></clipPath></defs>
    <g clipPath={`url(#${id})`}>
      {ci&&<polygon points={band} fill={color} opacity={.12}/>}
      <path d={path(values)} fill="none" stroke={C.bg} strokeWidth={20} strokeLinejoin="round"/>
      <path d={path(values)} fill="none" stroke={color} strokeWidth={9} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dashed?'17 11':undefined}/>
    </g>
    {values.map((v,i)=>pos>=i?<circle key={i} cx={x(i)} cy={y(v)} r={i===11?12:7.5} fill={i===11&&!dashed&&focusEndpoint?C.accent:color} stroke={C.bg} strokeWidth={3}/>:null)}
  </g>;
}

export const KidsChart:React.FC<Props>=({variant})=>{
 const frame=useCurrentFrame();const {fps}=useVideoConfig();const t=frame/fps;
 const history=variant==='history';
 // Draw the first eleven bins, hold, then reveal the top-1% upswing.
 // Fractional positions reveal a straight segment, never invent a data observation.
 const recentPos=t<4.8?10*ramp(t,.6,4.0):10+ramp(t,4.8,5.9);
 const oldPos=11*ramp(t,.6,3.7);
 const newStarted=t>=.6;
 const shown=history?ramp(t,8.4,8.8):ramp(t,5.8,6.15);
 const vals=data.bins.map(b=>history?b.historicalRecent:b.recent);
 const early=data.bins.map(b=>b.early);
 // Keep the observed early curve as a reference while a copy morphs on
 // fixed axes. Intermediate coordinates are presentation, not estimates.
 const transition=ramp(t,5.2,8.2);
 const morph=transition*transition*(3-2*transition);
 const moving=early.map((v,i)=>v+(vals[i]-v)*morph);
 const movingColor=interpolateColors(morph,[0,1],[C.seriesAlt,C.series]);
 const title=history?['Smaller families.','Except at the top.']:['The third kid','and the top 1%'];
 return <AbsoluteFill style={{backgroundColor:C.bg}}>
 <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{fontVariantNumeric:'tabular-nums lining-nums'}}>
  <rect width="1080" height="1920" fill={C.bg}/>
  <text x="88" y="244" fontFamily={FONT} fontSize="40" fontWeight="600" fill={C.dim}>FAMILY SIZE / INCOME</text>
  {title.map((line,i)=><text key={line} x="88" y={342+i*87} fill={C.text} fontFamily={SERIF} fontSize="82" fontWeight="800" letterSpacing="-1.2">{line}</text>)}
  <text x="88" y="505" fill={C.dim} fontFamily={FONT} fontSize="40" fontWeight="600">Families with 3+ children (%)</text>
  {history&&t<8.4?<text x="88" y="566" fill={movingColor} fontFamily={FONT} fontSize="40" fontWeight="600">{t<5.2?'1989–1998 surveys':t<8.2?'1989–1998 → 2013–2025':'2013–2025 surveys'}</text>:history?<text x="88" y="566" opacity={shown} fill={C.text} fontFamily={FONT} fontSize="43" fontWeight="700">
   Top 1%: <tspan fill={C.seriesAlt}>{early[11].toFixed(1)}%</tspan><tspan fill={C.dim}> → </tspan><tspan fill={C.series}>{vals[11].toFixed(1)}%</tspan>
  </text>:<text x="88" y="566" fill={C.series} fontFamily={FONT} fontSize="40" fontWeight="600">2013–2025 surveys</text>}
  {[30,35,40,45,50,55,60].map(v=><g key={v}>
   <line x1={L} x2={R+14} y1={y(v)} y2={y(v)} stroke={C.grid} strokeWidth="2"/>
   <text x={L-22} y={y(v)+14} textAnchor="end" fill={C.dim} fontFamily={FONT} fontSize="40" fontWeight="600">{v}%</text>
  </g>)}
  {history&&t>=5.2&&<Line values={early} pos={11} color={C.seriesAlt} opacity={.8*ramp(t,5.2,5.4)} id="history-reference" focusEndpoint={false}/>}
  {history&&<Line values={moving} pos={t<.6?-1:oldPos} color={movingColor} id="history-morph" focusEndpoint={transition===1}/>}
  {!history&&newStarted&&<Line values={vals} pos={recentPos} color={C.series} id="recent-curve"/>}
  {history&&t>=1.2&&<text x={x(0)+10} y={y(early[0])-25} fill={C.seriesAlt} opacity={ramp(t,1.2,1.5)} fontFamily={FONT} fontSize="40" fontWeight="700" stroke={C.bg} strokeWidth="9" paintOrder="stroke">1989–1998</text>}
  {history&&t>=8.2&&<text x={x(0)+10} y={y(vals[0])-27} fill={C.series} opacity={ramp(t,8.2,8.5)} fontFamily={FONT} fontSize="40" fontWeight="700" stroke={C.bg} strokeWidth="9" paintOrder="stroke">2013–2025</text>}
  {!history&&<text x={R+12} y={y(vals[11])-46} textAnchor="end" opacity={shown} fill={C.accent} fontFamily={FONT} fontSize="64" fontWeight="800" stroke={C.bg} strokeWidth="11" paintOrder="stroke">{Math.round(vals[11])}%</text>}
  {data.bins.map((b,i)=><g key={b.bin}>
   <line x1={x(i)} x2={x(i)} y1={B+8} y2={B+18} stroke={C.dim} strokeWidth="2"/>
   <text x={x(i)} y={B+48} transform={`rotate(-58 ${x(i)} ${B+48})`} textAnchor="end" fill={i===11?C.accent:C.dim} fontFamily={FONT} fontSize="40" fontWeight={i===11?800:600}>{b.label.replace('-', '–')}</text>
  </g>)}
  <text x="88" y="1312" fill={C.text} fontFamily={FONT} fontSize="40" fontWeight="600">Income percentile within age group →</text>
  <text x="88" y="1368" fill={C.dim} fontFamily={FONT} fontSize="40">SCF families · Reference person 45–64</text>
  {!history&&<text x="88" y="1420" fill={C.dim} fontFamily={FONT} fontSize="38">Includes grown children living elsewhere.</text>}
  {history&&<text x="88" y="1420" fill={C.dim} fontFamily={FONT} fontSize="40">Usual income; 1989/92: actual</text>}
 </svg>
 </AbsoluteFill>;
};
export const KidsRoot:React.FC=()=> <>
 <Composition id="KidsTitle" component={KidsTitle} width={1080} height={480} fps={30} durationInFrames={90}/>
 <Composition id="StockOwnership" component={StockOwnership} width={1080} height={1920} fps={30} durationInFrames={420}/>
 <Composition id="KidsIncome" component={KidsChart} defaultProps={{variant:'income'} as Props} width={1080} height={1920} fps={30} durationInFrames={360}/>
 <Composition id="KidsHistory" component={KidsChart} defaultProps={{variant:'history'} as Props} width={1080} height={1920} fps={30} durationInFrames={450}/>
</>;
registerRoot(KidsRoot);
