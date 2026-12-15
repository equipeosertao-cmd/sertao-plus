import numpy as np, soundfile as sf
SR=48000; BPM=120; B=60/BPM; T=167.7; N=int(SR*T)
L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(7)
def add(sig,t,g=1.0,pan=0.0):
    i=int(t*SR); s=sig[:max(0,N-i)]
    if i>=N: return
    L[i:i+len(s)]+=s*g*(1-max(0,pan)); R[i:i+len(s)]+=s*g*(1+min(0,pan))
def env(n,a,d): 
    t=np.arange(n)/SR; e=np.minimum(1,t/max(a,1e-4))*np.exp(-t/d); return e
def kick():
    n=int(.45*SR); t=np.arange(n)/SR
    f=45+110*np.exp(-t*30); ph=2*np.pi*np.cumsum(f)/SR
    return np.tanh(1.6*np.sin(ph)*np.exp(-t*7))
def clap():
    n=int(.3*SR); x=rng.standard_normal(n)
    from scipy.signal import butter,lfilter
    b,a=butter(2,[900/(SR/2),5000/(SR/2)],'band'); x=lfilter(b,a,x)
    e=np.zeros(n)
    for o in (0,.011,.022): 
        i=int(o*SR); e[i:]+=np.exp(-np.arange(n-i)/SR*(60 if o<.02 else 14))
    return x*e*.9
def hat(op=False):
    n=int((.25 if op else .06)*SR); x=rng.standard_normal(n)
    from scipy.signal import butter,lfilter
    b,a=butter(2,7000/(SR/2),'high'); x=lfilter(b,a,x)
    return x*np.exp(-np.arange(n)/SR*(12 if op else 70))*.35
def note(m): return 440*2**((m-69)/12)
def saw(f,n,det=0.0):
    t=np.arange(n)/SR; s=0
    for d in (-det,0,det): s=s+2*((t*f*(1+d))%1)-1
    return s/3
def lp(x,fc):
    from scipy.signal import butter,lfilter
    b,a=butter(2,min(fc,SR/2-100)/(SR/2)); return lfilter(b,a,x)
# progression Am F C G (2s each bar)
prog=[(50,[62,66,69]),(57,[61,64,69]),(59,[62,66,71]),(55,[62,67,71])]
def bar_chord(k): return prog[k%4]
# pad entire track
for k in range(85):
    t0=k*2; root,ch=bar_chord(k); n=int(2.05*SR)
    p=sum(saw(note(m),n,0.004) for m in ch)/len(ch)
    fc=900 if (t0<8 or 155.99<=t0<157.99) else 1800
    if t0>=164.7: fc=600
    p=lp(p,fc)*env(n,.25,6)*np.minimum(1,(n-np.arange(n))/(.08*SR))
    g=.17 if t0<164.7 else .10
    add(p,t0,g,pan=.3); add(np.roll(p,300),t0,g,pan=-.3)
full=lambda t:(8.4<=t<155.99) or (157.99<=t<164.7)
# drums + bass + arp
for i in range(int(T/ (B/2))):
    t=i*B/2; beat=i//2; off=i%2
    if t>=164.7: break
    if full(t):
        if off==0: add(kick(),t,.9)
        if off==0 and beat%2==1: add(clap(),t,.5)
        add(hat(off==1),t,.5 if off else .3,pan=.2); add(hat(False),t+B/4,.25,pan=-.2)
        k=int(t//2); root,ch=bar_chord(k)
        n=int(B/2*SR*.9); b=lp(saw(note(root-12 if root<55 else root-24),n,.003),700)*env(n,.005,.15)
        add(np.tanh(b*2)*(.42 if off else .15),t)
        # arp 16ths
        for s in range(2):
            ts=t+s*B/4; m=ch[(i*2+s)%len(ch)]+12
            n2=int(.18*SR); a=(np.sin(2*np.pi*note(m)*np.arange(n2)/SR)+.5*np.sin(4*np.pi*note(m)*np.arange(n2)/SR))*env(n2,.002,.09)
            add(a,ts,.16,pan=(.4 if s else -.4))
    elif t<8.4:
        if off==0 and t>=4.4: add(kick(),t,.35)
    elif 155.99<=t<157.99:
        # build: 16th snare roll accelerating
        frac=(t-155.99)/2
        if off==0 or frac>.5: add(clap(),t,.15+.35*frac)
# riser noise 47-51
n=int(4*SR); x=rng.standard_normal(n); tt=np.arange(n)/n
from scipy.signal import butter,lfilter
y=np.zeros(n)
for j in range(0,n,2400):
    fc=300+8000*tt[j]**2; b,a=butter(2,fc/(SR/2)); y[j:j+2400]=lfilter(b,a,x[j:j+2400])
add(y[:int(2*SR)]*np.linspace(0,1,int(2*SR))**2*.25,155.99)
# impacts
def boom():
    n=int(3*SR); t=np.arange(n)/SR; f=38+60*np.exp(-t*6)
    s=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*1.2)
    nz=lp(rng.standard_normal(n),1500)*np.exp(-t*4)*.3
    return np.tanh((s+nz)*1.5)
add(boom(),8.4,.6); add(boom(),157.99,.9); add(boom(),164.7,.7)
# final chord ring 58-60
mix=np.stack([L,R],1)
mix/=np.max(np.abs(mix))/0.89
fo=int(1.0*SR); mix[-fo:]*=np.linspace(1,0,fo)[:,None]
sf.write('/tmp/com/audio/music_convite_u.wav',mix,SR)
