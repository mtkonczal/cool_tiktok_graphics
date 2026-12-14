#!/usr/bin/env python3
"""Verify actual exports and generate a sheet of animation stages."""
from pathlib import Path
import subprocess,json
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parent.parent/'out/third-kid-graphics'
shots=[];checks=[]
for slug,dur,moments in [('three-kids-by-income',12,[1,3.8,5.3,11.5]),('three-kids-history',15,[2,4.3,6.7,14.5]),('stock-ownership',14,[2,4,6.2,13.5])]:
 p=root/('2026-10-20-three-kids-by-income-no-ci.mp4' if slug=='three-kids-by-income' else '2026-10-20-three-kids-history-morph-comparison.mp4' if slug=='three-kids-history' else f'2026-10-19-{slug}.mp4')
 d=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)],text=True));v=d['streams'][0]
 assert (v['width'],v['height'])==(1080,1920)
 assert v['r_frame_rate']=='30/1' and int(v['nb_frames'])==dur*30
 assert abs(float(d['format']['duration'])-dur)<.01
 assert not any(s['codec_type']=='audio' for s in d['streams'])
 subprocess.run(['ffmpeg','-v','error','-threads','2','-i',str(p),'-f','null','-'],check=True)
 checks.append({'file':p.name,'seconds':dur,'frames':int(v['nb_frames']),'width':1080,'height':1920,'audio':'none','full_decode':'passed'})
 for i,t in enumerate(moments):
  q=root/f'{slug}-stage-{i}.png';subprocess.run(['ffmpeg','-y','-v','error','-ss',str(t),'-i',str(p),'-frames:v','1','-vf','scale=270:480',str(q)],check=True)
  im=Image.new('RGB',(270,506),'#191510');im.paste(Image.open(q),(0,26));ImageDraw.Draw(im).text((8,7),f'{slug} / {t:.1f}s',fill='white');shots.append(im)
 subprocess.run(['ffmpeg','-y','-v','error','-ss',str(dur-.1),'-i',str(p),'-frames:v','1',str(root/f'{slug}-final.png')],check=True)
sheet=Image.new('RGB',(1080,506*((len(shots)+3)//4)),'#191510')
for i,im in enumerate(shots):sheet.paste(im,((i%4)*270,(i//4)*506))
sheet.save(root/'animation-checkpoints.jpg',quality=95)
(root/'validation.json').write_text(json.dumps(checks,indent=2)+'\n')
print(json.dumps(checks,indent=2))
