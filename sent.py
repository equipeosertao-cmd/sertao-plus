import json,re
P=[0,8.40,22.21,31.97,51.06,69.19,86.76,93.59,116.88,128.78,157.99,164.69]
S=[(4.79,5.58),(8.04,8.40),(9.87,10.38),(21.65,22.21),(22.92,23.31),(25.61,25.99),(28.62,29.05),(31.38,31.97),(50.47,51.06),(51.95,52.47),(58.72,59.18),(61.11,61.44),(66.56,66.96),(68.54,69.19),(70.00,70.42),(72.48,73.01),(77.80,78.53),(81.29,82.07),(82.42,82.78),(85.99,86.76),(88.89,89.20),(92.89,93.59),(98.04,98.38),(103.54,104.37),(107.38,107.74),(110.01,110.77),(113.64,114.10),(116.34,116.88),(121.79,122.14),(125.15,125.69),(128.22,128.78),(130.82,131.22),(141.23,141.54),(142.27,142.57),(145.72,146.12),(149.50,150.13),(154.12,154.55),(157.39,157.99),(159.22,159.59),(161.37,161.85),(162.45,162.78)]
T={3:["Primeiro passo: entre em quiplus.com.br,","toque em Mais e depois em Enviar canal.","Vai abrir o formulário Envie seu canal."],
4:["Segundo passo: escolha o que você vai enviar.","Para canal de TV, use o link m3u8 da sua transmissão.","Para rádio, use o link do stream de áudio.","E para uma live especial, use o link da live no YouTube.","Serve para web TV, web rádio e também para TV e rádio tradicionais."],
5:["Terceiro passo: preencha os dados.","Escreva o nome do canal e o gênero, como notícias, música ou esporte.","Cole o link da transmissão ao vivo.","Informe a cidade, o estado e a região, que viram filtros nos Gráficos de audiência.","E conte um pouco sobre o seu canal."],
6:["Quarto passo: envie a capa e os banners do canal.","Se quiser, cadastre a programação, para aparecer o que está passando agora e o que vem a seguir.","Deixe um e-mail de contato, que só a nossa equipe vê.","Por fim, confirme que o link é público e toque em Enviar canal."],
8:["Depois de aprovado, acompanhe a sua audiência em Mais, Gráficos.","É um ranking público das TVs e das rádios, com os líderes de cada gênero e de cada cidade.","Você vê os acessos, os pontos, o percentual e quantas posições o canal subiu ou desceu.","E pode filtrar por período, local e gênero, tanto no ranking de TV quanto no de rádio."],
9:["Cada canal tem a sua própria página nos Gráficos,","com os acessos, os pontos de audiência, a posição geral, a posição no gênero e na cidade,","e um gráfico com os acessos semana a semana."]}
def v(s): return len(re.findall(r'[aeiouáéíóúâêôãõà]',s.lower().replace('m3u8','eme tres u oito').replace('.com.br',' ponto com ponto bê erre')))
out={}
for k,sents in T.items():
  a,b=P[k-1],P[k]
  sil=[(x,y) for x,y in S if x>a+0.1 and y<b-0.1]
  # speech-time mapping
  def sp2t(u):
    t=a
    for x,y in sil:
      if t+u<=x: return t+u
      u-= (x-t); t=y
    return t+u
  tot=(b-a)-sum(y-x for x,y in sil)
  # trim trailing pause at end of part
  ends=[x for x,y in S if abs(y-b)<0.05]
  if ends: tot-= (b-ends[0])
  V=[v(s) for s in sents]; c=0; st=[]
  for vv in V:
    e=sp2t(tot*c/sum(V))
    # snap to a pause end within 1s
    cand=[y for x,y in sil if abs(y-e)<1.0]
    if cand and c>0: e=min(cand,key=lambda y:abs(y-e))
    st.append(round(e-a,2)); c+=vv
  out[k]=st; print(k,round(b-a,2),st,[round(x-a,2) for x,y in sil])
json.dump(out,open('/tmp/scripts/sent.json','w'))
