'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
type Point = { x: number; y: number };
const DIGIT_TEMPLATES: Record<string, Point[]> = {
  '2': [{x:.1,y:.2},{x:.28,y:.04},{x:.72,y:.04},{x:.91,y:.2},{x:.84,y:.39},{x:.1,y:.94},{x:.92,y:.94}],
  '3': [{x:.12,y:.08},{x:.77,y:.08},{x:.9,y:.27},{x:.54,y:.49},{x:.85,y:.53},{x:.92,y:.76},{x:.76,y:.94},{x:.1,y:.94}],
  '4': [{x:.68,y:.96},{x:.68,y:.04},{x:.08,y:.63},{x:.94,y:.63}],
  '5': [{x:.9,y:.06},{x:.2,y:.06},{x:.17,y:.44},{x:.72,y:.42},{x:.91,y:.58},{x:.85,y:.82},{x:.67,y:.95},{x:.12,y:.93}],
  '6': [{x:.82,y:.05},{x:.4,y:.16},{x:.14,y:.48},{x:.16,y:.77},{x:.37,y:.94},{x:.7,y:.94},{x:.88,y:.75},{x:.75,y:.57},{x:.2,y:.58}],
  '7': [{x:.08,y:.06},{x:.92,y:.06},{x:.4,y:.96}],
  '8': [{x:.52,y:.5},{x:.22,y:.39},{x:.19,y:.19},{x:.36,y:.04},{x:.68,y:.04},{x:.84,y:.2},{x:.79,y:.39},{x:.52,y:.5},{x:.2,y:.64},{x:.17,y:.82},{x:.35,y:.96},{x:.67,y:.96},{x:.84,y:.79},{x:.79,y:.62},{x:.52,y:.5}],
  '9': [{x:.78,y:.5},{x:.29,y:.49},{x:.13,y:.29},{x:.25,y:.08},{x:.57,y:.05},{x:.81,y:.21},{x:.8,y:.53},{x:.54,y:.85},{x:.2,y:.96}],
};
function resample(points: Point[], count=32): Point[] {
  let total=0; const distances=[0];
  for(let i=1;i<points.length;i++){ total+=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y); distances.push(total); }
  if(total<1e-6) return Array.from({length:count},()=>({x:0,y:0}));
  const out:Point[]=[];
  for(let n=0;n<count;n++){const d=total*n/(count-1);let i=1;while(i<distances.length-1&&distances[i]<d)i++;const span=distances[i]-distances[i-1]||1;const t=(d-distances[i-1])/span;out.push({x:points[i-1].x+(points[i].x-points[i-1].x)*t,y:points[i-1].y+(points[i].y-points[i-1].y)*t});}
  return out;
}
function normalize(points:Point[]):Point[]{const xs=points.map(p=>p.x),ys=points.map(p=>p.y);const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);const w=maxX-minX||1e-3,h=maxY-minY||1e-3,side=Math.max(w,h),cx=(minX+maxX)/2,cy=(minY+maxY)/2;return points.map(p=>({x:(p.x-cx)/side+.5,y:(p.y-cy)/side+.5}));}
function recognizeDigit(points:Point[]):string|null{
  if(points.length<8)return null;
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);const w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys),diag=Math.hypot(w,h)||1;
  const pathLength=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.y-points[i].y),0);
  const close=Math.hypot(points[0].x-points.at(-1)!.x,points[0].y-points.at(-1)!.y)/diag;
  // A closed loop is the most reliable signal for 0; a tall narrow stroke is 1.
  if(close<0.28&&pathLength/diag>1.45&&w/h>0.38&&w/h<1.75)return '0';
  if(h>w*1.18&&w/h<0.42&&pathLength/diag>0.62)return '1';
  const sample=resample(normalize(points));let best:string|null=null,bestDistance=Infinity;
  for(const[digit,path]of Object.entries(DIGIT_TEMPLATES)){const target=resample(path);let distance=0;for(let i=0;i<sample.length;i++)distance+=Math.hypot(sample[i].x-target[i].x,sample[i].y-target[i].y);distance/=sample.length;if(distance<bestDistance){bestDistance=distance;best=digit;}}
  return bestDistance<0.24?best:null;
}

type Props={value:string;onChange:(value:string)=>void;disabled?:boolean};
export default function AirWriteAmount({value,onChange,disabled=false}:Props){
  const videoRef=useRef<HTMLVideoElement|null>(null);const canvasRef=useRef<HTMLCanvasElement|null>(null);const streamRef=useRef<MediaStream|null>(null);const modelRef=useRef<HandLandmarker|null>(null);const rafRef=useRef<number|null>(null);const strokeRef=useRef<Point[]>([]);const penDownRef=useRef(false);const valueRef=useRef(value);valueRef.current=value;const changeRef=useRef(onChange);changeRef.current=onChange;const lastPointRef=useRef<Point|null>(null);
  const[loaded,setLoaded]=useState(false);const[active,setActive]=useState(false);const[status,setStatus]=useState('Start the camera, raise only your index finger to write one digit, then lower it to lock.');const[error,setError]=useState<string|null>(null);const[lastLocked,setLastLocked]=useState<string|null>(null);
  const stop=useCallback(()=>{if(rafRef.current!==null)cancelAnimationFrame(rafRef.current);rafRef.current=null;streamRef.current?.getTracks().forEach(t=>t.stop());streamRef.current=null;if(videoRef.current)videoRef.current.srcObject=null;penDownRef.current=false;strokeRef.current=[];lastPointRef.current=null;setActive(false);},[]);
  useEffect(()=>{let cancelled=false;void(async()=>{try{const fileset=await FilesetResolver.forVisionTasks(WASM_URL);const model=await HandLandmarker.createFromOptions(fileset,{baseOptions:{modelAssetPath:MODEL_URL,delegate:'GPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.65,minHandPresenceConfidence:.65,minTrackingConfidence:.65});if(cancelled)model.close();else{modelRef.current=model;setLoaded(true);}}catch(cause){if(!cancelled)setError(cause instanceof Error?cause.message:'Could not load the hand model.');}})();return()=>{cancelled=true;stop();modelRef.current?.close();};},[stop]);
  const commit=useCallback(()=>{if(!penDownRef.current)return;penDownRef.current=false;lastPointRef.current=null;const digit=recognizeDigit(strokeRef.current);strokeRef.current=[];if(digit){if(valueRef.current.length>=9){setStatus('Maximum of 9 digits reached. Clear the amount to start again.');return;}changeRef.current(valueRef.current+digit);setLastLocked(digit);setStatus(`Digit ${digit} locked. Raise your index again for the next digit.`);}else{setStatus('That stroke was unclear. Try drawing one digit larger; lower the index to lock it, or use the keypad to correct it.');}},[]);
  const scan=useCallback(()=>{const video=videoRef.current,canvas=canvasRef.current,model=modelRef.current;if(video&&canvas&&model&&video.readyState>=2){canvas.width=video.videoWidth||640;canvas.height=video.videoHeight||480;const ctx=canvas.getContext('2d');if(ctx){ctx.clearRect(0,0,canvas.width,canvas.height);const hand=model.detectForVideo(video,performance.now()).landmarks[0];if(hand){const indexUp=hand[8].y<hand[6].y;const fingersDown=[[12,10],[16,14],[20,18]].every(([tip,pip])=>hand[tip].y>=hand[pip].y);if(indexUp&&fingersDown){const raw={x:1-hand[8].x,y:hand[8].y};const prior=lastPointRef.current;const point=prior?{x:prior.x*.62+raw.x*.38,y:prior.y*.62+raw.y*.38}:raw;lastPointRef.current=point;penDownRef.current=true;strokeRef.current.push(point);ctx.strokeStyle='#fbbf24';ctx.lineWidth=Math.max(4,canvas.width*.007);ctx.lineCap='round';ctx.lineJoin='round';const trace=strokeRef.current;if(trace.length>1){ctx.beginPath();ctx.moveTo(trace[0].x*canvas.width,trace[0].y*canvas.height);for(const p of trace.slice(1))ctx.lineTo(p.x*canvas.width,p.y*canvas.height);ctx.stroke();}setLastLocked(null);setStatus('Writing one digit… lower your index to lock it before writing the next.');}else commit();}else commit();}}rafRef.current=requestAnimationFrame(scan);},[commit]);
  const start=async()=>{setError(null);try{if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera is not available in this browser.');const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});streamRef.current=stream;if(!videoRef.current)return;videoRef.current.srcObject=stream;await videoRef.current.play();setActive(true);rafRef.current=requestAnimationFrame(scan);}catch(cause){setError(cause instanceof Error?cause.message:'Camera access failed. Allow camera access and retry.');}};
  const undo=()=>{changeRef.current(valueRef.current.slice(0,-1));setLastLocked(null);setStatus('Removed the last locked digit.');};
  const clear=()=>{changeRef.current('');setLastLocked(null);strokeRef.current=[];penDownRef.current=false;setStatus('Cleared the amount. Write a digit or use the keypad.');};
  return <div className="space-y-3">
    <div className="flex min-h-14 items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 p-3" aria-live="polite"><span className="mr-1 text-xs uppercase tracking-wider text-slate-400">Locked digits</span>{value?value.split('').map((digit,index)=><span key={`${index}-${digit}`} className="flex h-10 w-9 items-center justify-center rounded-md border border-emerald-400/40 bg-emerald-400/10 font-mono text-xl text-emerald-200">{digit}</span>):<span className="text-sm text-slate-500">None yet</span>}{lastLocked&&<span className="ml-auto text-xs text-emerald-300">Locked: {lastLocked}</span>}</div>
    <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-700 bg-slate-950"><video ref={videoRef} playsInline muted className={`h-full w-full object-cover -scale-x-100 ${active?'block':'hidden'}`} /><canvas ref={canvasRef} className={`pointer-events-none absolute inset-0 h-full w-full -scale-x-100 ${active?'block':'hidden'}`} />{!active&&<div className="flex h-full items-center justify-center p-5 text-center text-sm text-slate-400">{loaded?'Camera is off. Start it to air-write digits.':'Loading hand model…'}</div>}<div className="absolute left-3 top-3 rounded-lg bg-slate-950/85 px-3 py-2 font-mono text-2xl text-emerald-300">{value||'—'}</div></div>
    <p className="text-sm text-slate-300" aria-live="polite">{status}</p>{error&&<p className="text-sm text-red-300">{error}</p>}
    <div className="flex flex-wrap gap-2">{!active?<button type="button" disabled={!loaded||disabled} onClick={start} className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm disabled:opacity-50">{loaded?'Start air-writing camera':'Loading model…'}</button>:<><button type="button" disabled={disabled||!penDownRef.current} onClick={commit} className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-200 disabled:opacity-50">Lock digit</button><button type="button" disabled={disabled} onClick={stop} className="rounded-lg border border-slate-700 px-4 py-2 text-sm">Stop camera</button></>}<button type="button" disabled={disabled||!value} onClick={undo} className="rounded-lg border border-slate-700 px-4 py-2 text-sm disabled:opacity-50">Undo last digit</button><button type="button" disabled={disabled||!value} onClick={clear} className="rounded-lg border border-slate-700 px-4 py-2 text-sm disabled:opacity-50">Clear</button></div>
    <p className="text-xs leading-5 text-slate-500">Write one digit at a time. Lower or hide your index finger—or tap “Lock digit”—before starting the next stroke. The keypad above remains available to correct the amount.</p>
  </div>;
}
