"""Compara duas trilhas (usado por scripts/music.test.ts): imprime a correlação dos espectrogramas
(log, janelas de 4096 a 22050 Hz; 1 = iguais) e a distância entre os perfis de classe de altura
(1 - cosseno de 12 classes entre 60 Hz e 2 kHz; 0 = mesmas notas)."""
import subprocess, sys, numpy as np
def load(f):
    raw=subprocess.run(["ffmpeg","-loglevel","error","-i",f,"-ac","1","-ar","22050","-f","s16le","-"],capture_output=True).stdout
    return np.frombuffer(raw,np.int16).astype(float)/32768
def spec(x,n=4096):
    fr=[np.abs(np.fft.rfft(x[i:i+n]*np.hanning(n))) for i in range(0,len(x)-n,n//2)]
    return np.log1p(np.array(fr)*10)
def chroma(S):
    f=np.fft.rfftfreq(4096,1/22050); c=np.zeros(12)
    m=(f>60)&(f<2000); pc=(np.round(12*np.log2(f[m]/440))+9)%12
    e=S[:,m].sum(0)
    for k in range(12): c[k]=e[pc==k].sum()
    return c/np.linalg.norm(c)
a,b=load(sys.argv[1]),load(sys.argv[2]); n=min(len(a),len(b)); A,B=spec(a[:n]),spec(b[:n])
corr=np.corrcoef(A.ravel(),B.ravel())[0,1]
print(f"{corr:.3f} {1-chroma(A)@chroma(B):.3f}")
