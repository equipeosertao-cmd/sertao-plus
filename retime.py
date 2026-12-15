import json,subprocess
P=[0,8.40,22.21,31.97,51.06,69.19,86.76,93.59,116.88,128.78,157.99,164.69]
D=lambda k:round(P[k]-P[k-1],3)
# narr target times (s from part start) for each click mark
A={'acesso':(3,[4.0,6.3]),'tipos':(4,[3.6,7.6,10.8,14.5]),
 'preencher':(5,[1.6,3.4,6.9,9.6,10.8,11.9,15.0]),
 'enviar':(6,[4.4,9.6,13.9]),'graficos':(8,[1.9,3.4,20.2]),'foco':(9,[1.0])}
def dur(f): return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))
for n,(k,tg) in A.items():
  for M in ('','M'):
    src=f'/tmp/recs/{n}{M}.mp4'; m=json.load(open(f'/tmp/recs/{n}{M}.marks.json'))
    assert len(m)==len(tg),(n,M,m)
    rd=dur(src); pd=D(k)
    xs=[0]+m+[rd]; ys=[0]+tg+[pd]
    parts=[];fc=''
    for i in range(len(xs)-1):
      f=(ys[i+1]-ys[i])/(xs[i+1]-xs[i])
      fc+=f'[0:v]trim={xs[i]}:{xs[i+1]},setpts=(PTS-STARTPTS)*{f:.4f}[v{i}];'
      parts.append(f'[v{i}]')
    fc+=''.join(parts)+f'concat=n={len(parts)}:v=1:a=0,fps=30,format=yuv420p[o]'
    subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-filter_complex',fc,'-map','[o]','-t',str(pd),'-c:v','libx264','-crf','17','-preset','veryfast',f'/tmp/com/public/rt/{n}{M}.mp4'],check=True)
    print(n,M,pd,round(dur(f'/tmp/com/public/rt/{n}{M}.mp4'),2),[round((ys[i+1]-ys[i])/(xs[i+1]-xs[i]),2) for i in range(len(xs)-1)])
