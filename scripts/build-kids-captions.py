"""Build captions from source word timing; keep display corrections explicit."""
from pathlib import Path
import json
root=Path(__file__).resolve().parent.parent
x=json.loads((root/'out/third-kid-review-v2/transcript/audio.json').read_text())
words=[]
for sentence in x['sentences']:
 cur=None
 for tok in sentence['tokens']:
  if tok['text'][:1].isspace():
   if cur:words.append(cur)
   cur=None
  text=tok['text'].strip()
  if not text:continue
  if cur:cur['text']+=text;cur['end']=tok['end']
  else:cur={'text':text,'start':tok['start'],'end':tok['end']}
 if cur:words.append(cur)
# Proper names from kids_script.md; ASR recognition fixes crosschecked with
# the independent Whisper pass. Remove only filler and a duplicated ASR word.
corrections=[];clean=[]
for w in words:
 old=w['text'];new=old
 if old.rstrip(',.').lower()=='uh':new=''
 if old=='hard' and 20.7<w['start']<21.0:new=''
 if old=='Louise':new='Louie'
 if old=='finance' and 8<w['start']<12:new='Finances'
 if old=='survey' and 8<w['start']<12:new='Survey'
 if old=='consumer' and 8<w['start']<12:new='Consumer'
 if old=='at' and 13<w['start']<17:new='that'
 if old=='arrested':new='Arrested'
 if old=='development':new='Development'
 if old=='Can' and 86.5<w['start']<86.9:
  # Whisper resolves the clipped sentence opener "We can"; Parakeet
  # omitted the first word. Keep the existing timing for the remaining phrase.
  clean.append({'text':'We','start':86.56,'end':w['start']})
  corrections.append({'time':86.56,'asr':'','caption':'We','basis':'Whisper word timing'})
  new='can'
 if new!=old:corrections.append({'time':w['start'],'asr':old,'caption':new})
 if new:clean.append({**w,'text':new})
# Never let a page cross a cut into/out of a full-screen chart or the title.
seams=[1414/30,1810/30,2538/30,2988/30]
pages=[];cur=[]
def flush():
 global cur
 if cur:pages.append({'words':cur,'start':cur[0]['start'],'end':cur[-1]['end']})
 cur=[]
for w in clean:
 prev=cur[-1] if cur else None
 chars=len(' '.join(q['text'] for q in cur))
 seam=prev and any(prev['start']<s<=w['start'] for s in seams)
 if cur and (chars+1+len(w['text'])>30 or w['start']-prev['end']>.6 or prev['text'].endswith(('.','?','!')) or seam):flush()
 cur.append(w)
flush()
# As in the approved mockup, avoid a single orphan word at a phrase end.
i=1
while i<len(pages):
 p=pages[i];prev=pages[i-1]
 seam=any(prev['start']<s<=p['start'] for s in seams)
 if len(p['words'])==1 and not prev['words'][-1]['text'].endswith(('.', '?', '!')) and p['start']-prev['end']<.6 and not seam and len(' '.join(w['text'] for w in prev['words']+p['words']))<=40:
  prev['words']+=p['words'];prev['end']=p['end'];pages.pop(i)
 else:i+=1
assert clean[0]['start']==0
assert all(a['start']<=b['start'] for a,b in zip(clean,clean[1:]))
assert len(clean)>500 and clean[-1]['end']<=167.6
(root/'src/kids/final-caption-pages.json').write_text(json.dumps(pages,indent=2)+'\n')
out=root/'out/third-kid-final';out.mkdir(exist_ok=True)
(out/'caption-wording-corrections.json').write_text(json.dumps(corrections,indent=2)+'\n')
(out/'caption-transcript.txt').write_text('\n'.join(f"{p['start']:.2f}–{p['end']:.2f}  "+' '.join(w['text'] for w in p['words']) for p in pages)+'\n')
def stamp(t):
 ms=round(t*1000);h,ms=divmod(ms,3600000);m,ms=divmod(ms,60000);s,ms=divmod(ms,1000)
 return f'{h:02}:{m:02}:{s:02},{ms:03}'
(root/'version_2_captions.srt').write_text('\n\n'.join(f"{i+1}\n{stamp(p['start'])} --> {stamp(min(p['end']+.25,pages[i+1]['start'] if i+1<len(pages) else 167.5333))}\n"+' '.join(w['text'] for w in p['words']) for i,p in enumerate(pages))+'\n')
print(f'{len(clean)} words in {len(pages)} caption pages. Corrections: {corrections}')
