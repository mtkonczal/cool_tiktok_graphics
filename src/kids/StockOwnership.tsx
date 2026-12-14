import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import '../fonts';
import {BUTTER_ON_ESPRESSO} from '../themes/butter_on_espresso';
import stock from './stock-data.json';
const C=BUTTER_ON_ESPRESSO.palettes.petrol;
const FONT='Archivo, sans-serif',SERIF='Playfair Display, Georgia, serif';
const L=184,R=864,T=640,B=1130;
const x=(p:number)=>L+(R-L)*p/100;
const y=(p:number)=>B-(B-T)*p/100;
const ramp=(t:number,a:number,b:number)=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
const d=stock.curve.map((p,i)=>`${i?'L':'M'}${x(p.x)},${y(p.y)}`).join(' ');

export const StockOwnership:React.FC=()=>{
 const t=useCurrentFrame()/useVideoConfig().fps;
 // Reveal the observed cumulative curve in three stages; never move y-values.
 const pos=t<4.5?50*ramp(t,.9,3.4):t<6.6?50+40*ramp(t,4.5,6.1):90+10*ramp(t,6.6,8.1);
 const bottom=ramp(t,3.35,3.75),top=ramp(t,7.8,8.4),eq=ramp(t,.2,.7);
 return <AbsoluteFill style={{backgroundColor:C.bg}}><svg width="1080" height="1920" viewBox="0 0 1080 1920" style={{fontVariantNumeric:'tabular-nums lining-nums'}}>
  <rect width="1080" height="1920" fill={C.bg}/>
  <text x="88" y="244" fontFamily={FONT} fontSize="40" fontWeight="600" fill={C.dim}>STOCK OWNERSHIP / WEALTH</text>
  {['Who owns','the stock market?'].map((line,i)=><text key={line} x="88" y={342+i*87} fill={C.text} fontFamily={SERIF} fontSize="82" fontWeight="800" letterSpacing="-1.2">{line}</text>)}
  <text x="88" y="505" fill={C.dim} fontFamily={FONT} fontSize="40" fontWeight="600">Share of families’ stock (cumulative)</text>
  <text x="88" y="566" fill={C.series} fontFamily={FONT} fontSize="40" fontWeight="600">2025 · Ranked by net worth</text>
  {[0,20,40,60,80,100].map(v=><g key={v}>
   <line x1={L} x2={R+14} y1={y(v)} y2={y(v)} stroke={C.grid} strokeWidth="2"/>
   <text x={L-22} y={y(v)+14} textAnchor="end" fill={C.dim} fontFamily={FONT} fontSize="40" fontWeight="600">{v}%</text>
   <line x1={x(v)} x2={x(v)} y1={B+7} y2={B+17} stroke={C.dim} strokeWidth="2"/>
   <text x={x(v)} y={B+67} textAnchor="middle" fill={C.dim} fontFamily={FONT} fontSize="40" fontWeight="600">{v}</text>
  </g>)}
  <g opacity={eq}>
   <path d={`M${L},${B} L${R},${T}`} fill="none" stroke={C.dim} strokeWidth="3" strokeDasharray="13 13"/>
   <line x1="225" x2="285" y1="705" y2="705" stroke={C.dim} strokeWidth="3" strokeDasharray="13 13"/>
   <text x="305" y="719" fill={C.dim} fontFamily={FONT} fontSize="40">Equal holdings</text>
  </g>
  <defs><clipPath id="stock-reveal"><rect x={L-12} y={T-16} width={(R-L)*pos/100+12} height={B-T+32}/></clipPath>
   <marker id="stock-arrow" markerWidth="9" markerHeight="9" refX="4.5" refY="4.5" orient="auto-start-reverse"><path d="M1,1 L8,4.5 L1,8 Z" fill={C.accent}/></marker>
  </defs>
  <g clipPath="url(#stock-reveal)">
   <path d={d} fill="none" stroke={C.bg} strokeWidth="19" strokeLinejoin="round"/>
   <path d={d} fill="none" stroke={C.series} strokeWidth="9" strokeLinejoin="round" strokeLinecap="round"/>
  </g>
  <g opacity={bottom}>
   <circle cx={x(50)} cy={y(stock.bottom50)} r="10" fill={C.series} stroke={C.bg} strokeWidth="3"/>
   <text x={x(50)} y="1041" textAnchor="middle" fill={C.text} fontFamily={FONT} fontSize="40" fontWeight="700" stroke={C.bg} strokeWidth="10" paintOrder="stroke">Bottom 50%</text>
   <text x={x(50)} y="1093" textAnchor="middle" fill={C.text} fontFamily={FONT} fontSize="44" fontWeight="800" stroke={C.bg} strokeWidth="10" paintOrder="stroke">own {Math.round(stock.bottom50)}%</text>
  </g>
  <g opacity={top}>
   <circle cx={x(90)} cy={y(stock.bottom90)} r="11" fill={C.accent} stroke={C.bg} strokeWidth="3"/>
   <line x1={x(92)} x2={x(92)} y1={y(100)+7} y2={y(stock.bottom90)-7} stroke={C.accent} strokeWidth="4" markerStart="url(#stock-arrow)" markerEnd="url(#stock-arrow)"/>
   <text x={x(92)-32} y="834" textAnchor="end" fill={C.accent} fontFamily={FONT} fontSize="44" fontWeight="700" stroke={C.bg} strokeWidth="10" paintOrder="stroke">Top 10%</text>
   <text x={x(92)-32} y="901" textAnchor="end" fill={C.accent} fontFamily={FONT} fontSize="60" fontWeight="800" stroke={C.bg} strokeWidth="10" paintOrder="stroke">own {Math.round(stock.top10)}%</text>
  </g>
  <text x="88" y="1312" fill={C.text} fontFamily={FONT} fontSize="40" fontWeight="600">Family wealth percentile →</text>
  <text x="88" y="1368" fill={C.dim} fontFamily={FONT} fontSize="40">SCF 2025 · All families</text>
  <text x="88" y="1420" fill={C.dim} fontFamily={FONT} fontSize="40">Includes funds and retirement accounts</text>
 </svg></AbsoluteFill>;
};
