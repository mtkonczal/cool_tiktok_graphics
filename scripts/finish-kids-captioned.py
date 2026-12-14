"""Mux and verify the full approved caption export after the Remotion render."""
from pathlib import Path
import subprocess,json,re
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parent.parent
p=root/'out/third-kid-final';dst=root/'version_2_captioned.mp4'
def probe(f):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
subprocess.run(['ffmpeg','-y','-v','error','-i',str(p/'picture.mp4'),'-i',str(p/'audio-leveled.m4a'),'-map','0:v:0','-map','1:a:0','-c','copy','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart',str(dst)],check=True)
d=probe(dst);v=next(s for s in d['streams'] if s['codec_type']=='video');a=next(s for s in d['streams'] if s['codec_type']=='audio')
assert (v['width'],v['height'])==(1080,1920)
assert v['r_frame_rate']=='30/1' and int(v['nb_frames'])==5026
assert abs(float(d['format']['duration'])-167.601633)<.05
assert a['sample_rate']=='48000'
subprocess.run(['ffmpeg','-v','error','-i',str(dst),'-f','null','-'],check=True)
r=subprocess.run(['ffmpeg','-hide_banner','-i',str(dst),'-vn','-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json','-f','null','-'],text=True,capture_output=True,check=True)
(p/'final-loudness.log').write_text(r.stderr)
m=json.loads(re.findall(r'\{[^{}]+\}',r.stderr)[-1])
assert -14.5<=float(m['input_i'])<=-13.5
assert float(m['input_tp'])<=-1.0
moments=[0,1.2,2.8,3.3,7.6,21.4,35.7,46,49.5,58.7,87.8,94.7,120.7,133.2,154.4,167]
sheet=Image.new('RGB',(1080,2020),'#191510')
for i,t in enumerate(moments):
 f=p/f'qa-{i:02}.png'
 subprocess.run(['ffmpeg','-y','-v','error','-ss',str(t),'-i',str(dst),'-vf','scale=270:480','-frames:v','1',str(f)],check=True)
 sheet.paste(Image.open(f),((i%4)*270,(i//4)*505+25));ImageDraw.Draw(sheet).text(((i%4)*270+8,(i//4)*505+6),str(t)+'s',fill='white')
sheet.save(p/'caption-checkpoints.jpg',quality=96)
# Full-resolution shots to inspect first-word presence and chart clearance.
for label,t in [('first-frame',0),('opening-final',1.2),('income-final',58.7),('history-final',94.7),('closing-final',167)]:
 subprocess.run(['ffmpeg','-y','-v','error','-ss',str(t),'-i',str(dst),'-frames:v','1',str(p/f'{label}.png')],check=True)
result={'file':str(dst),'frames':5026,'fps':30,'resolution':[1080,1920],'seconds':d['format']['duration'],'audio_sample_rate':a['sample_rate'],'integrated_lufs':float(m['input_i']),'true_peak_dbtp':float(m['input_tp']),'loudness_range_lu':float(m['input_lra']),'full_decode':'passed','caption_start':0,'caption_pages':len(json.loads((root/'src/kids/final-caption-pages.json').read_text()))}
(p/'validation.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
